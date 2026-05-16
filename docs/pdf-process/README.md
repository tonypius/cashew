# PDF Password Removal and Excel Conversion Tool

This tool removes password protection from PDF files and converts them to Excel format using Docling's advanced ML-powered table extraction.

## Features

- **Remove password protection** from PDF files
- **Extract tables to Excel** using Docling's ML models - perfect for financial documents
- **Consolidate tables** into a single sheet for easy analysis
- **Automatic table detection** and proper cell separation
- Password stored securely in config file
- Simple command-line interface

## Requirements

- Python 3.12 (required for Docling/PyTorch compatibility)
- Virtual environment with required packages

## Installation

### Step 1: Install Python 3.12

Since Docling requires PyTorch, you need Python 3.12:

```bash
# Fix Homebrew permissions if needed (requires sudo password)
sudo chown -R $(whoami) /usr/local/share/man/man8
chmod u+w /usr/local/share/man/man8

# Install Python 3.12
brew install python@3.12
```

### Step 2: Create Virtual Environment with Python 3.12

```bash
# Remove existing virtual environment if it exists
rm -rf .venv

# Create new virtual environment with Python 3.12
uv venv --python 3.12

# OR if using standard venv:
# python3.12 -m venv .venv
```

### Step 3: Install Dependencies

```bash
# Using uv (recommended)
uv pip install -r requirements.txt

# OR using pip
.venv/bin/pip install -r requirements.txt
```

**Dependencies installed:**
- `docling` - Advanced PDF table extraction (ML-based)
- `pypdf` - PDF password removal
- `pandas` & `openpyxl` - Excel file creation
- `numpy<2` - Required for PyTorch compatibility

### Step 4: Configure Password

Edit `config.json` and add your PDF password:

```json
{
  "pdf_password": "your-actual-password"
}
```

**Important:** The `config.json` file is in `.gitignore` to prevent accidentally committing your password.

## Usage

### Basic Usage - Remove Password Only

```bash
python remove_password.py /path/to/protected.pdf
```

This will:
- Remove the password from `protected.pdf`
- Save the unlocked version as `output/protected_unlocked.pdf`

### Convert to Excel (Multi-Sheet)

```bash
python remove_password.py /path/to/protected.pdf --convert-to-excel
```

This will:
- Remove the password from the PDF
- Extract all tables using Docling
- Save each table as a separate sheet in Excel
- Output: `output/document.xlsx`

**Example output:**
```
Found table with shape: (7, 10)
Found table with shape: (30, 5)
Saving 12 table(s) to Excel...
  - Table_1: 1 rows x 6 columns
  - Table_2: 7 rows x 10 columns
  ...
Successfully converted to Excel: output/document.xlsx
```

### Convert with Consolidation (Single-Sheet)

```bash
python remove_password.py /path/to/protected.pdf --convert-to-excel --consolidate
```

This will:
- Remove the password from the PDF
- Extract all tables using Docling
- Create TWO Excel files:
  - `output/document.xlsx` - Multi-sheet (one sheet per table)
  - `output/document_consolidated.xlsx` - Single sheet with all tables combined

**Consolidated output includes:**
- Section headers showing which table each data came from
- All tables stacked vertically in one sheet
- Empty rows between tables for readability

**Example:**
```
Consolidating tables into single sheet...
  - Added Table_1: 1 rows
  - Added Table_2: 7 rows
  ...
Successfully consolidated 12 tables
Total rows: 189
Saved to: output/document_consolidated.xlsx
```

### Custom Output Directory

```bash
python remove_password.py /path/to/protected.pdf --output-dir /custom/path --convert-to-excel --consolidate
```

## File Structure

```
paisa-preprocess/
├── .venv/                  # Virtual environment
├── output/                 # Output directory for processed files
├── config.json             # Password configuration (not in git)
├── remove_password.py      # Main script
├── requirements.txt        # Python dependencies
├── .gitignore             # Git ignore file
└── README.md              # This file
```

## Troubleshooting

### Python Version Issues

If you get errors about PyTorch compatibility:

```bash
# Check your Python version
.venv/bin/python --version

# Should show Python 3.12.x
# If not, recreate the venv with Python 3.12
```

### NumPy Version Error

If you see "NumPy 1.x cannot be run in NumPy 2.x" error:

```bash
uv pip install "numpy<2" --force-reinstall
```

### Incorrect Password

If you get "Failed to decrypt PDF" error:
- Check that the password in `config.json` is correct
- Ensure there are no extra spaces or quotes around the password

### Docling Import Errors

If you get Docling import errors:
```bash
uv pip install docling pandas openpyxl "numpy<2"
```

### Slow Conversion

Docling uses machine learning models and takes 2-3 minutes per PDF:
- Normal processing time: 1-3 minutes for a 10-page document
- Uses significant CPU (200%+) during processing
- First run downloads ML models (can be slow)

This is normal - Docling's ML-powered extraction provides the best quality for complex financial PDFs.

### No Tables Found

If PDF conversion says "No tables found":
- The PDF might not contain structured tables
- A markdown version will be saved for reference
- Ensure your PDF has clear table structures

## How It Works

1. **Password Removal**: Uses PyPDF to decrypt and save unlocked PDF
2. **Table Extraction**: Docling's ML models identify and extract tables with proper structure
3. **Excel Generation**: Each table becomes a sheet in the Excel file
4. **Consolidation** (optional): All tables are combined into a single sheet with separators

## Why Docling?

Docling is specifically designed for financial and business documents:
- ✅ ML-powered table detection
- ✅ Proper cell separation and structure
- ✅ Handles complex layouts
- ✅ Works with Python 3.12
- ✅ Best quality for financial PDFs

## Dependencies

- `docling` - Advanced PDF parsing and table extraction (ML-based)
- `pypdf` - PDF password removal
- `python-dotenv` - Environment variable management
- `pandas` - Data manipulation for table handling
- `openpyxl` - Excel file creation
- `numpy<2` - Required for PyTorch/transformers compatibility

## Security Notes

- Never commit `config.json` to version control
- The `.gitignore` file is configured to exclude sensitive files
- Consider using environment variables for production use

## License

This project is for personal/internal use.
