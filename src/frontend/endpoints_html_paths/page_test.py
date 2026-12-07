"""Test page renderer."""


def render_page_test(net_request_handler, event_data: dict, app_data: dict):
    """Render the test page."""
    WebResponse = app_data.get('iface').get('WebResponse')
    page_body = '''
<!doctype html>
<html>
<head>
  <style>
    body { font-family: sans-serif; }
  </style>
</head>
<body>
  <h1>Test</h1>
  <p>Hello.</p>
</body>
</html>
'''
    return WebResponse(
        status_code = 200,
        content_type = 'text/html',
        body = page_body,
        headers = [],
    )
