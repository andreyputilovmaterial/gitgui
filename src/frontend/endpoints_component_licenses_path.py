"""Serve vendored component license texts at /component-licenses/<id>/LICENSE.

The payloads come from the lazily-loaded ``get_software_licenses`` getter on
``app_data['iface']`` (see src/main_gitgui_program.py and the build-time
``bundle-license-files-into-py`` program that generates
``src/GENERATED/SOFTWARE_LICENSES_FILES.py``).
"""

from urllib.parse import urlparse


def handle_request_component_licenses(net_request_handler, event_data: dict, app_data: dict):
    WebResponse = app_data.get('iface').get('WebResponse')

    method = net_request_handler.command
    if method not in ('GET', 'HEAD'):
        return WebResponse(
            status_code=405,
            content_type='text/plain',
            body=f'http method not supported: {method}',
            headers=[],
        )

    get_software_licenses = (app_data.get('iface') or {}).get('get_software_licenses')
    if get_software_licenses is None:
        return WebResponse(status_code=404, content_type='text/plain', body='', headers=[])

    licenses = get_software_licenses() if callable(get_software_licenses) else []
    path_parsed = urlparse(net_request_handler.path).path

    for entry in licenses:
        if entry.get('url') != path_parsed:
            continue
        get_payload = entry.get('get_payload')
        payload = get_payload() if callable(get_payload) else ''
        return WebResponse(
            status_code=200,
            content_type='text/plain',
            body=payload,
            headers=[],
        )

    return WebResponse(
        status_code=404,
        content_type='text/plain',
        body=f'license not found: {path_parsed}',
        headers=[],
    )
