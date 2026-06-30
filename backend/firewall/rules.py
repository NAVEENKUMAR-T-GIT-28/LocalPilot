"""Thin lookup over config's persisted rules."""

import config


def get_rule(tool: str) -> str:
    """Returns 'allow' | 'block' | 'pending' for a given tool name.
    Defaults to 'allow' if the tool has no explicit rule."""
    return config.get_rule(tool)