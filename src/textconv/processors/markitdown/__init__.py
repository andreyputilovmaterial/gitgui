

from pathlib import Path
from io import BytesIO

MarkItDown = None
markitdown_import_success = None
markitdown_import_error = None

try:
	from markitdown import MarkItDown, StreamInfo
	markitdown_import_success = True
except ImportError as e:
	markitdown_import_error = e
	markitdown_import_success = False






def consume_all_and_emit_as_chunks(buffer):
    while True:
        chunk = buffer.read()
        if not chunk:
            break
        yield chunk




def textconv(inpFile,filename):
    if not markitdown_import_success:
        raise Exception( f'TEXTCONV MarkItDown: MarkItDown module is not available - wide range of file formats cannot currently be processed ({markitdown_import_error})' )
    md = MarkItDown()
    # file = BytesIO(inpFile.read())
    file = BytesIO()
    total_datasize_counter = 0
    for p in consume_all_and_emit_as_chunks(inpFile):
        total_datasize_counter += len(p) if p else 0
        file.write(p)
    if not (total_datasize_counter>0):
        return ''
    file.seek(0)
    result = md.convert_stream(
        file,
        stream_info=StreamInfo(
            # mimetype="application/something",
            extension=Path(filename).suffix,
        ),
    )
    return result.text_content


