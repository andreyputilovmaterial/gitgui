"""Component & license registry page renderer."""

import html

from .template.make_html import make_html
from .common import (
    check_query_string_flag,
    make_default_assets_list,
    render_block_html_page_navigatation_block,
)


def _lic_is_url(value) -> bool:
    return bool(value) and str(value).startswith(('http://', 'https://'))


def _lic_render_value(value) -> str:
    """Render a scalar registry value as HTML (link, or plain text)."""
    if value is None or value == '':
        return ''
    if _lic_is_url(value):
        safe = html.escape(str(value))
        return f'<a href="{safe}" target="_blank" rel="noopener">{safe}</a>'
    return html.escape(str(value))


def _lic_authors(value) -> str:
    if not value:
        return ''
    items = []
    for entry in value:
        if isinstance(entry, dict):
            name = str(entry.get('name', ''))
            role = entry.get('role')
            items.append(f'{name} ({role})' if role else name)
        else:
            items.append(str(entry))
    return html.escape(', '.join(items))


def _lic_license(entry: dict) -> str:
    """Render ``license`` + ``license_spdx`` together (e.g. ``MIT License MIT``)."""
    if not isinstance(entry, dict):
        return ''
    name = entry.get('license')
    spdx = entry.get('license_spdx')
    if not name and not spdx:
        return ''
    bits = []
    if name:
        bits.append(html.escape(str(name)))
    if spdx:
        bits.append(html.escape(str(spdx)))
    return ' '.join(bits)


def _lic_entry(heading: str, ident: str, dl_rows: str) -> str:
    ident_html = f' <span class="gitgui-lic-ident">{html.escape(ident)}</span>' if ident else ''
    return f'<div class="gitgui-lic-entry"><h3>{html.escape(heading)}{ident_html}</h3><dl>{dl_rows}</dl></div>'


def _lic_component_entry(comp: dict) -> str:
    name = comp.get('name') or comp.get('id') or '?'
    comp_id = comp.get('id', '')
    version = comp.get('version')

    ident_bits = []
    if comp_id and str(comp_id) != str(name):
        ident_bits.append(str(comp_id))
    if version is not None:
        ident_bits.append(f'v{version}')
    ident = ' · '.join(ident_bits)

    rows = []

    def row(label, value):
        if value is None or value == '':
            return
        rows.append(f'<dt>{html.escape(label)}</dt><dd>{_lic_render_value(value)}</dd>')

    license_html = _lic_license(comp)
    if license_html:
        rows.append(f'<dt>License</dt><dd>{license_html}</dd>')
    authors_html = _lic_authors(comp.get('authors'))
    if authors_html:
        rows.append(f'<dt>Authors</dt><dd>{authors_html}</dd>')
    row('Homepage', comp.get('homepage'))
    row('Source', comp.get('source'))
    row('Repository', comp.get('repository'))
    license_local = comp.get('license_local')
    if license_local and comp_id:
        license_url = comp.get('license_url') or f'/component-licenses/{comp_id}/LICENSE'
        href = html.escape(str(license_url))
        rows.append(f'<dt>License file</dt><dd><a href="{href}" target="_blank" rel="noopener">{html.escape(str(license_local))}</a></dd>')
    row('License remote', comp.get('license_remote'))
    row('Note', comp.get('note'))

    return _lic_entry(name, ident, ''.join(rows))


def render_component_licenses_html(software_licenses: dict) -> str:
    """Render the component & license registry as a compact technical listing."""
    if not isinstance(software_licenses, dict):
        return '<div class="gitgui-licenses"><p>No component &amp; license registry available.</p></div>'

    meta = software_licenses.get('meta', {}) or {}
    components = software_licenses.get('components', []) or []
    notes = meta.get('notes', []) if isinstance(meta, dict) else []

    parts = []

    title = meta.get('title') if isinstance(meta, dict) else None
    if title:
        parts.append(f'<p class="gitgui-lic-meta">{html.escape(str(title))}</p>')

    parts.append('<h2>Components</h2>')
    for comp in components:
        if isinstance(comp, dict):
            parts.append(_lic_component_entry(comp))

    if notes:
        parts.append('<h2>Notes</h2>')
        parts.append('<ul class="gitgui-lic-notes">')
        for note in notes:
            parts.append(f'<li>{html.escape(str(note))}</li>')
        parts.append('</ul>')

    return '<div class="gitgui-licenses">' + ''.join(parts) + '</div>'


def render_page_component_licenses(net_request_handler, event_data: dict, app_data: dict):
    """Render the component & license registry page."""
    WebResponse = app_data.get('iface').get('WebResponse')
    year = app_data.get("credentials:year")
    software_licenses = app_data.get('software_licenses', {})

    page_body = make_html(
        title = 'git ui - component licenses',
        header_block = render_block_html_page_navigatation_block(pagename='Component licenses', config=app_data),
        footer_block = f'@AP 2026-{html.escape(year)}',
        h1 = 'Component licenses',
        assets = [] + \
            make_default_assets_list(app_data) + \
            [
            ],
        body_css_classes= ['gitgui','gitgui-page-component-licenses','gitui-embed' if check_query_string_flag(net_request_handler,'embed') else '',],
        banners = [
        ],
        sections = [
            f'<div class="container">{render_component_licenses_html(software_licenses)}</div>',
        ],
    )

    return WebResponse(
        status_code = 200,
        content_type = 'text/html',
        body = page_body,
        headers = [],
    )
