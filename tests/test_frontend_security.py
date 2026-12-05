"""Tests for the filesystem-access security assessment (src/frontend/endpoints_componentslib/security_accessing_filesystem.py)."""

from types import SimpleNamespace

from src.frontend.endpoints_componentslib.security_accessing_filesystem import (
    assess_request_security,
    SecurityAssessment,
)


def _handler(client_address):
    return SimpleNamespace(client_address=client_address)


def _config(host='localhost'):
    return {'http_host': host}


def test_loopback_client_and_localhost_server_allowed():
    assessment = assess_request_security(
        _handler(('127.0.0.1', 1234)), '/componentslib/filepicker', _config()
    )
    assert isinstance(assessment, SecurityAssessment)
    assert assessment.allowed is True
    assert assessment.reason == ''


def test_ipv6_loopback_allowed():
    assessment = assess_request_security(
        _handler(('::1', 1234)), '/x', _config()
    )
    assert assessment.allowed is True


def test_non_loopback_client_denied():
    assessment = assess_request_security(
        _handler(('192.168.1.10', 1234)), '/x', _config()
    )
    assert assessment.allowed is False
    assert 'loopback' in assessment.reason


def test_missing_client_address_denied():
    assessment = assess_request_security(
        SimpleNamespace(), '/x', _config()
    )
    assert assessment.allowed is False


def test_server_not_localhost_denied():
    assessment = assess_request_security(
        _handler(('127.0.0.1', 1234)), '/x', _config(host='0.0.0.0')
    )
    assert assessment.allowed is False
    assert 'localhost' in assessment.reason


def test_missing_http_host_denied():
    assessment = assess_request_security(
        _handler(('127.0.0.1', 1234)), '/x', {}
    )
    assert assessment.allowed is False
