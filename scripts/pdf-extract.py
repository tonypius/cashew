#!/usr/bin/env python3
"""
PDF table extraction for Cashew.
Extracts tables from bank statement PDFs using Docling and outputs CSV to stdout.

Usage: python3 pdf-extract.py <input.pdf> [--password XXX]
"""

import argparse
import csv
import io
import sys
from pathlib import Path


def remove_password(input_path: str, password: str) -> str | None:
    """Remove PDF password and return path to unlocked file, or None if not needed."""
    from pypdf import PdfReader, PdfWriter

    reader = PdfReader(input_path)
    if not reader.is_encrypted:
        return input_path

    if not password:
        print("Error: PDF is encrypted but no password provided", file=sys.stderr)
        return None

    if not reader.decrypt(password):
        print("Error: Incorrect PDF password", file=sys.stderr)
        return None

    # Write unlocked version to temp file
    unlocked = str(Path(input_path).with_suffix('.unlocked.pdf'))
    writer = PdfWriter()
    for page in reader.pages:
        writer.add_page(page)
    with open(unlocked, 'wb') as f:
        writer.write(f)
    return unlocked


def extract_tables_to_csv(pdf_path: str) -> str:
    """Extract all tables from PDF and return as CSV string."""
    from docling.document_converter import DocumentConverter
    import pandas as pd

    converter = DocumentConverter()
    result = converter.convert(pdf_path)

    all_tables: list[pd.DataFrame] = []

    for item, _ in result.document.iterate_items():
        if item.__class__.__name__ == 'TableItem':
            try:
                df = item.export_to_dataframe()
                if df is not None and not df.empty:
                    all_tables.append(df)
            except Exception:
                pass

    if not all_tables:
        print("Warning: No tables found in PDF", file=sys.stderr)
        return ""

    # Use the first table's headers, concatenate all tables
    # Strip separator rows (=== Table_N ===) that Docling might add
    combined = pd.concat(all_tables, ignore_index=True)

    # Filter out separator rows
    sep_mask = combined.apply(
        lambda row: row.astype(str).str.startswith('===').any(), axis=1
    )
    combined = combined[~sep_mask].reset_index(drop=True)

    # Convert to CSV string
    output = io.StringIO()
    combined.to_csv(output, index=False)
    return output.getvalue()


def main():
    parser = argparse.ArgumentParser(description='Extract tables from PDF to CSV')
    parser.add_argument('input_pdf', help='Path to PDF file')
    parser.add_argument('--password', default='', help='PDF password (if encrypted)')
    args = parser.parse_args()

    pdf_path = Path(args.input_pdf)
    if not pdf_path.exists():
        print(f"Error: File not found: {pdf_path}", file=sys.stderr)
        sys.exit(1)

    # Step 1: Remove password if needed
    unlocked_path = remove_password(str(pdf_path), args.password)
    if unlocked_path is None:
        sys.exit(1)

    # Step 2: Extract tables to CSV
    try:
        csv_content = extract_tables_to_csv(unlocked_path)
    except ImportError as e:
        print(f"Error: Missing dependency: {e}", file=sys.stderr)
        print("Install with: pip install docling pandas pypdf", file=sys.stderr)
        sys.exit(1)
    except Exception as e:
        print(f"Error: {e}", file=sys.stderr)
        sys.exit(1)

    if not csv_content:
        sys.exit(1)

    # Output CSV to stdout
    print(csv_content, end='')

    # Cleanup temp file
    if unlocked_path != str(pdf_path):
        Path(unlocked_path).unlink(missing_ok=True)


if __name__ == '__main__':
    main()
