"""Compatibility shim package for the former CI HTTP extractors.

The HTTP connectors were unified into ``crawlers.sources`` (one
implementation per source). Local browser extractors live strictly in the
private local adapter package and are never imported here.
"""
