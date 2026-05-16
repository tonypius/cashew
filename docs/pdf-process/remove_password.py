#!/usr/bin/env python3
"""
PDF Password Removal and Conversion Script

This script removes password protection from PDFs and optionally converts them to Excel format.
Usage: python remove_password.py <input_pdf_path> [--convert-to-excel]
"""

import argparse
import json
import sys
from pathlib import Path
from pypdf import PdfReader, PdfWriter


def load_config():
    """Load configuration from config.json"""
    config_path = Path(__file__).parent / "config.json"

    if not config_path.exists():
        print("Error: config.json not found. Please create it with your PDF password.")
        print("Example config.json:")
        print('{')
        print('  "pdf_password": "your-password-here"')
        print('}')
        sys.exit(1)

    with open(config_path, 'r') as f:
        config = json.load(f)

    if 'pdf_password' not in config:
        print("Error: 'pdf_password' key not found in config.json")
        sys.exit(1)

    return config


def remove_password(input_pdf_path, output_pdf_path, password):
    """
    Remove password from a PDF file

    Args:
        input_pdf_path: Path to the password-protected PDF
        output_pdf_path: Path where the unlocked PDF will be saved
        password: Password to unlock the PDF

    Returns:
        bool: True if successful, False otherwise
    """
    try:
        # Read the password-protected PDF
        reader = PdfReader(input_pdf_path)

        # Check if the PDF is encrypted
        if reader.is_encrypted:
            # Try to decrypt with the provided password
            if not reader.decrypt(password):
                print(f"Error: Failed to decrypt PDF. Incorrect password.")
                return False
            print(f"Successfully decrypted PDF")
        else:
            print("Note: PDF is not password-protected")

        # Create a writer object and copy all pages
        writer = PdfWriter()
        for page in reader.pages:
            writer.add_page(page)

        # Write the unlocked PDF
        with open(output_pdf_path, 'wb') as output_file:
            writer.write(output_file)

        print(f"Successfully saved unlocked PDF to: {output_pdf_path}")
        return True

    except FileNotFoundError:
        print(f"Error: Input file not found: {input_pdf_path}")
        return False
    except Exception as e:
        print(f"Error removing password: {str(e)}")
        return False


def convert_to_excel_docling(pdf_path, output_excel_path):
    """
    Convert PDF to Excel format using Docling

    Args:
        pdf_path: Path to the PDF file
        output_excel_path: Path where the Excel file will be saved

    Returns:
        bool: True if successful, False otherwise
    """
    try:
        from docling.document_converter import DocumentConverter
        import pandas as pd

        print(f"Converting PDF to Excel using Docling...")

        # Initialize the converter with default options
        # Docling will automatically handle table extraction
        converter = DocumentConverter()

        # Convert the document
        print(f"Processing: {pdf_path}")
        result = converter.convert(str(pdf_path))

        print(f"Conversion completed. Extracting tables...")

        # Method 1: Try to get tables directly
        tables = []
        for item, level in result.document.iterate_items():
            # Check if it's a table element
            if item.__class__.__name__ == 'TableItem':
                try:
                    # Export table to dataframe
                    df = item.export_to_dataframe()
                    if df is not None and not df.empty:
                        tables.append(df)
                        print(f"Found table with shape: {df.shape}")
                except Exception as e:
                    print(f"Warning: Could not export table: {e}")

        # Method 2: If no tables found, try to parse the entire document
        if not tables:
            print("No structured tables found. Attempting full document export...")
            try:
                # Export to markdown and save
                markdown_content = result.document.export_to_markdown()
                md_path = output_excel_path.with_suffix('.md')
                with open(md_path, 'w', encoding='utf-8') as f:
                    f.write(markdown_content)
                print(f"Saved markdown version to: {md_path}")

                # Try to export to dict and create dataframe
                doc_dict = result.document.export_to_dict()

                # Try to find tables in the dictionary structure
                if 'main_text' in doc_dict:
                    # Parse the text content for table-like structures
                    print("Attempting to parse text content for table structures...")

            except Exception as e:
                print(f"Error exporting document: {e}")

        if not tables:
            print("Warning: No tables could be extracted from PDF")
            print("The PDF may not contain structured table data")
            return False

        # Save tables to Excel
        print(f"Saving {len(tables)} table(s) to Excel...")
        with pd.ExcelWriter(output_excel_path, engine='openpyxl') as writer:
            for idx, df in enumerate(tables):
                sheet_name = f"Table_{idx + 1}"
                df.to_excel(writer, sheet_name=sheet_name, index=False)
                print(f"  - {sheet_name}: {df.shape[0]} rows x {df.shape[1]} columns")

        print(f"Successfully converted to Excel: {output_excel_path}")
        return True

    except ImportError as e:
        print(f"Error: Missing dependency: {e}")
        print("Install with: uv pip install docling pandas openpyxl")
        return False
    except Exception as e:
        print(f"Error converting to Excel with Docling: {str(e)}")
        import traceback
        traceback.print_exc()
        return False


def consolidate_excel_tables(input_excel_path, output_excel_path):
    """
    Consolidate all tables from multi-sheet Excel into a single sheet
    All tables are stacked vertically starting at column A (without column headers)

    Args:
        input_excel_path: Path to the multi-sheet Excel file
        output_excel_path: Path where the consolidated Excel will be saved

    Returns:
        bool: True if successful, False otherwise
    """
    try:
        import pandas as pd

        print(f"\nConsolidating tables into single sheet...")
        print(f"Reading: {input_excel_path}")

        # Read all sheets from the Excel file
        excel_file = pd.ExcelFile(input_excel_path)
        all_rows = []

        for sheet_name in excel_file.sheet_names:
            df = pd.read_excel(excel_file, sheet_name=sheet_name)
            if not df.empty:
                # Add separator row showing which table this is
                separator_row = [f"=== {sheet_name} ==="] + [""] * (df.shape[1] - 1)
                all_rows.append(separator_row)

                # Add all data rows (without column headers)
                for _, row in df.iterrows():
                    all_rows.append(row.tolist())

                # Add empty row between tables
                empty_row = [""] * df.shape[1]
                all_rows.append(empty_row)

                print(f"  - Added {sheet_name}: {len(df)} rows x {len(df.columns)} columns")

        if not all_rows:
            print("Error: No data found in input Excel file")
            return False

        # Find maximum number of columns needed
        max_cols = max(len(row) for row in all_rows)

        # Pad all rows to have the same number of columns
        for row in all_rows:
            while len(row) < max_cols:
                row.append("")

        # Create dataframe with generic column names
        column_names = [f"Col{i+1}" for i in range(max_cols)]
        consolidated_df = pd.DataFrame(all_rows, columns=column_names)

        # Write to new Excel file without index
        consolidated_df.to_excel(output_excel_path, sheet_name='All_Tables', index=False)

        print(f"Successfully consolidated {len(excel_file.sheet_names)} tables")
        print(f"Total rows: {len(consolidated_df)}")
        print(f"Maximum columns: {max_cols}")
        print(f"Saved to: {output_excel_path}")

        return True

    except Exception as e:
        print(f"Error consolidating Excel tables: {str(e)}")
        import traceback
        traceback.print_exc()
        return False


def convert_to_excel(pdf_path, output_excel_path, consolidate=False):
    """
    Convert PDF to Excel format using Docling

    Args:
        pdf_path: Path to the PDF file
        output_excel_path: Path where the Excel file will be saved
        consolidate: If True, create an additional consolidated single-sheet Excel

    Returns:
        bool: True if successful, False otherwise
    """
    # Convert using Docling
    success = convert_to_excel_docling(pdf_path, output_excel_path)

    if not success:
        return False

    # If consolidation is requested, create consolidated version
    if consolidate:
        consolidated_path = output_excel_path.parent / f"{output_excel_path.stem}_consolidated.xlsx"
        consolidate_excel_tables(output_excel_path, consolidated_path)

    return True


def main():
    """Main function"""
    parser = argparse.ArgumentParser(
        description='Remove password from PDF and optionally convert to Excel'
    )
    parser.add_argument(
        'input_pdf',
        type=str,
        help='Path to the password-protected PDF file'
    )
    parser.add_argument(
        '--convert-to-excel',
        action='store_true',
        help='Convert the PDF to Excel format after removing password'
    )
    parser.add_argument(
        '--consolidate',
        action='store_true',
        help='Create an additional consolidated Excel file with all tables in a single sheet'
    )
    parser.add_argument(
        '--output-dir',
        type=str,
        default='output',
        help='Output directory for processed files (default: output/)'
    )

    args = parser.parse_args()

    # Load configuration
    config = load_config()
    password = config['pdf_password']

    # Validate input file
    input_path = Path(args.input_pdf)
    if not input_path.exists():
        print(f"Error: Input file does not exist: {input_path}")
        sys.exit(1)

    # Create output directory
    output_dir = Path(args.output_dir)
    output_dir.mkdir(exist_ok=True)

    # Generate output filename
    unlocked_pdf_path = output_dir / f"{input_path.stem}_unlocked.pdf"

    # Remove password
    print(f"Processing: {input_path}")
    success = remove_password(input_path, unlocked_pdf_path, password)

    if not success:
        sys.exit(1)

    # Convert to Excel if requested
    if args.convert_to_excel:
        excel_path = output_dir / f"{input_path.stem}.xlsx"
        print(f"\nConverting to Excel using Docling...")
        convert_to_excel(unlocked_pdf_path, excel_path, consolidate=args.consolidate)

    print("\nProcessing complete!")


if __name__ == "__main__":
    main()
