import os
import json
import shutil
from pathlib import Path

# Paths
BACKEND_DIR = Path(__file__).parent.resolve()
STORAGE_DIR = BACKEND_DIR / "storage"
DATA_JSON_PATH = STORAGE_DIR / "data.json"
WORKSPACE_DIR = BACKEND_DIR / "workspace"

def reset_storage():
    """Resets the audit log in storage/data.json while preserving settings and rules."""
    print("Resetting audit log in storage/data.json...")
    if not DATA_JSON_PATH.exists():
        print(" -> storage/data.json does not exist. Nothing to reset.")
        return

    try:
        # Load existing data
        with open(DATA_JSON_PATH, "r", encoding="utf-8") as f:
            data = json.load(f)
        
        # Clear only the audit log
        data["audit_log"] = []
        
        # Save back
        with open(DATA_JSON_PATH, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2)
        print(" -> Audit log cleared. Settings and rules preserved.")
    except Exception as e:
        print(f" -> Error updating storage/data.json: {e}")

def reset_workspace():
    """Removes all files and subdirectories inside the workspace directory."""
    print("Clearing workspace directory...")
    if not WORKSPACE_DIR.exists():
        print(" -> Workspace directory does not exist.")
        return

    # Delete all items inside workspace
    for item in WORKSPACE_DIR.iterdir():
        try:
            if item.is_file() or item.is_symlink():
                item.unlink()
                print(f" -> Deleted file: {item.name}")
            elif item.is_dir():
                shutil.rmtree(item)
                print(f" -> Deleted directory: {item.name}")
        except Exception as e:
            print(f" -> Error deleting {item.name}: {e}")
    print(" -> Workspace directory cleared successfully.")

def main():
    print("=== SecureFlow Backend Data Reset ===")
    reset_storage()
    reset_workspace()
    print("=====================================")
    print("Reset complete. Interaction data has been cleared.")

if __name__ == "__main__":
    main()
