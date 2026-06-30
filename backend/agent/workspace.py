"""
Compatibility shim for the legacy agent workspace module.

The actual implementation has been extracted to the `workspace` package
at the root level. Existing consumers (like routers/files.py, multi_step.py)
continue to import from here without breaking.
"""

from workspace import (
    delete_file as delete,
    list_files as list_tree,
    read_file as read,
    resolve_safe_path as _resolve,
    search_files,
    write_file as write,
)

__all__ = [
    "list_tree",
    "read",
    "write",
    "delete",
    "search_files",
    "_resolve",
]