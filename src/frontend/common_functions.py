
# from bs4 import BeautifulSoup
import sys # for checking pinliner
import re
from pathlib import Path
import json
from datetime import datetime




def is_in_pinliner():
    for p in sys.meta_path:
        try:
            cls_str = f'{(p.__class__)}'
            if re.match(r'.*\.InlinerImporter\b.*',cls_str):
                return True
        except:
            pass
    return False


class JSONEncoder(json.JSONEncoder):
    def default(self, obj):
        if isinstance(obj, Path):
            return f'{obj}'
        if isinstance(obj, datetime):
            return obj.isoformat()
        if isinstance(obj, Exception):
            return f'{obj}'
        return super().default(obj)



def get_matching_endpoint(path, endpoints):

    def check_if_pattern_matches(path, pattern):
        if callable(pattern):
            if pattern(f'{path}'):
                return f'{path}'
        elif isinstance(pattern, str):
            if f'{path}' == f'{pattern}':
                return f'{path} ' # let's add a space to increase returned piece length, that is the priority for exact match
        elif isinstance(pattern, re.Pattern):
            matches = re.match(pattern,f'{path}')
            if matches:
                return f'{matches[0]}'
        return None

    # longest matching
    best_match = None
    best_length = -1

    for pattern, renderer in endpoints.items():
        matching_str = check_if_pattern_matches(path,pattern)
        if matching_str is not None:
            if len(matching_str) > best_length:
                best_match = renderer
                best_length = len(matching_str)
    if best_match:
        return best_match

    return None


def read_file_stream_to_chunks(file_object, chunk_size=1024):
    """Reads file stream and yields chunks

    Please apply lock when calling read_file_stream_to_chunks"""
    while True:
        chunk = file_object.read(chunk_size)
        if not chunk:
            break
        yield chunk
