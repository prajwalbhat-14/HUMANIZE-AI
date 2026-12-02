"""In-memory rendering for plain-text, DOCX, and PDF writing exports."""

import os
import re
from io import BytesIO
from xml.sax.saxutils import escape

from docx import Document
from docx.shared import Inches
from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer
import reportlab


SUPPORTED_EXPORT_FORMATS = ("txt", "docx", "pdf")
REFERENCE_SECTION_HEADINGS = {
    "bibliography",
    "reference list",
    "references",
    "works cited",
}
MARKDOWN_HEADING = re.compile(r"^(#{1,6})[ \t]+(.+?)\s*$")


class DocumentExportError(ValueError):
    """Raised when source text cannot be safely rendered as a document."""


def _normalized_lines(text):
    """Return display lines while treating common newline encodings equally."""
    normalized = text.replace("\r\n", "\n").replace("\r", "\n")
    return normalized.split("\n")


def _line_format(line, in_references):
    """Identify explicit headings without inferring structure from prose."""
    heading = MARKDOWN_HEADING.match(line)
    if heading:
        heading_text = heading.group(2)
        kind = (
            "references"
            if heading_text.strip().casefold() in REFERENCE_SECTION_HEADINGS
            else "heading"
        )
        return kind, min(len(heading.group(1)), 6), heading_text
    if line.strip().casefold() in REFERENCE_SECTION_HEADINGS:
        return "references", 1, line
    return ("reference" if in_references else "body"), None, line


def _validate_renderable_text(text):
    try:
        text.encode("utf-8")
    except UnicodeEncodeError as error:
        raise DocumentExportError(
            "Text contains characters that cannot be exported."
        ) from error

    if any(ord(character) < 32 and character not in "\t\n\r" for character in text):
        raise DocumentExportError(
            "Text contains unsupported control characters."
        )


def render_txt(text):
    """Return the input text unchanged as UTF-8 bytes."""
    _validate_renderable_text(text)
    return text.encode("utf-8")


def render_docx(text):
    """Create a DOCX with paragraph, explicit heading, and reference formatting."""
    _validate_renderable_text(text)
    document = Document()
    document.core_properties.title = "HumanizeAI writing export"
    in_references = False

    for line in _normalized_lines(text):
        if not line:
            document.add_paragraph()
            continue

        kind, level, display_text = _line_format(line, in_references)
        if kind == "heading":
            document.add_heading(display_text, level=level)
        elif kind == "references":
            in_references = True
            document.add_heading(display_text, level=level)
        else:
            paragraph = document.add_paragraph(display_text)
            if kind == "reference":
                paragraph.paragraph_format.left_indent = Inches(0.5)
                paragraph.paragraph_format.first_line_indent = Inches(-0.5)

    output = BytesIO()
    document.save(output)
    return output.getvalue()


def _register_pdf_fonts():
    """Register ReportLab's bundled Vera fonts for common Unicode text."""
    font_directory = os.path.join(os.path.dirname(reportlab.__file__), "fonts")
    font_files = {
        "HumanizeAIVera": "Vera.ttf",
        "HumanizeAIVera-Bold": "VeraBd.ttf",
    }
    for font_name, filename in font_files.items():
        if font_name not in pdfmetrics.getRegisteredFontNames():
            path = os.path.join(font_directory, filename)
            if not os.path.isfile(path):
                raise DocumentExportError(
                    "The PDF font resources are not available."
                )
            pdfmetrics.registerFont(TTFont(font_name, path))
    pdfmetrics.registerFontFamily(
        "HumanizeAIVera",
        normal="HumanizeAIVera",
        bold="HumanizeAIVera-Bold",
        italic="HumanizeAIVera",
        boldItalic="HumanizeAIVera-Bold",
    )


def _build_pdf_story(text):
    """Build the paginated PDF flowables with heading/reference formatting."""
    _validate_renderable_text(text)
    _register_pdf_fonts()

    styles = getSampleStyleSheet()
    body_style = ParagraphStyle(
        "HumanizeAIExportBody",
        parent=styles["BodyText"],
        fontName="HumanizeAIVera",
        fontSize=10.5,
        leading=15,
        alignment=TA_LEFT,
        textColor=colors.black,
        spaceAfter=6,
        splitLongWords=True,
    )
    reference_style = ParagraphStyle(
        "HumanizeAIExportReference",
        parent=body_style,
        leftIndent=0.5 * inch,
        firstLineIndent=-0.5 * inch,
    )
    story = []
    in_references = False
    for line in _normalized_lines(text):
        if not line:
            story.append(Spacer(1, 6))
            continue

        kind, level, display_text = _line_format(line, in_references)
        if kind == "heading":
            style = styles["Heading{}".format(level)]
            heading_style = ParagraphStyle(
                "HumanizeAIExportHeading{}".format(level),
                parent=style,
                fontName="HumanizeAIVera-Bold",
                textColor=colors.HexColor("#17233c"),
                keepWithNext=True,
            )
            story.append(Paragraph(escape(display_text), heading_style))
        elif kind == "references":
            in_references = True
            heading_style = ParagraphStyle(
                "HumanizeAIExportReferencesHeading",
                parent=styles["Heading1"],
                fontName="HumanizeAIVera-Bold",
                textColor=colors.HexColor("#17233c"),
                keepWithNext=True,
            )
            story.append(Paragraph(escape(display_text), heading_style))
        else:
            paragraph_style = reference_style if kind == "reference" else body_style
            story.append(Paragraph(escape(display_text), paragraph_style))

    return story


def render_pdf(text):
    """Create a paginated PDF with headings and reference hanging indents."""
    story = _build_pdf_story(text)
    output = BytesIO()
    document = SimpleDocTemplate(
        output,
        pagesize=letter,
        leftMargin=0.85 * inch,
        rightMargin=0.85 * inch,
        topMargin=0.8 * inch,
        bottomMargin=0.8 * inch,
        title="HumanizeAI writing export",
    )
    try:
        document.build(story)
    except (UnicodeError, ValueError) as error:
        raise DocumentExportError(
            "Text contains characters that cannot be exported to PDF."
        ) from error
    return output.getvalue()


def render_document(text, export_format):
    """Render validated text in one of the supported document formats."""
    if export_format == "txt":
        return render_txt(text)
    if export_format == "docx":
        return render_docx(text)
    if export_format == "pdf":
        return render_pdf(text)
    raise DocumentExportError("format must be txt, docx, or pdf.")
