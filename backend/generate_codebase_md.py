import os

def generate_codebase_md():
    base_dir = r"c:\Users\navee\OneDrive\Desktop\New Project\intern\backend"
    output_file = r"c:\Users\navee\OneDrive\Desktop\New Project\intern\codebase.md"
    
    exclude_dirs = {".venv", "__pycache__", ".git", "workspace"}
    exclude_files = {".DS_Store"}
    
    # 1. Build directory tree structure
    tree_lines = ["backend/"]
    
    def build_tree(current_dir, prefix=""):
        try:
            entries = sorted(os.listdir(current_dir))
        except Exception:
            return
            
        # Filter entries
        entries = [e for e in entries if e not in exclude_files and not (os.path.isdir(os.path.join(current_dir, e)) and e in exclude_dirs)]
        
        for i, entry in enumerate(entries):
            path = os.path.join(current_dir, entry)
            is_last = (i == len(entries) - 1)
            connector = "└── " if is_last else "├── "
            
            if os.path.isdir(path):
                tree_lines.append(f"{prefix}{connector}{entry}/")
                new_prefix = prefix + ("    " if is_last else "│   ")
                build_tree(path, new_prefix)
            else:
                tree_lines.append(f"{prefix}{connector}{entry}")

    build_tree(base_dir)
    tree_str = "\n".join(tree_lines)
    
    # 2. Gather source code of all files
    source_content = []
    
    def collect_source(current_dir):
        try:
            entries = sorted(os.listdir(current_dir))
        except Exception:
            return
            
        for entry in entries:
            path = os.path.join(current_dir, entry)
            if os.path.isdir(path):
                if entry not in exclude_dirs:
                    collect_source(path)
            else:
                if entry not in exclude_files:
                    rel_path = os.path.relpath(path, os.path.dirname(base_dir)).replace(os.sep, "/")
                    try:
                        with open(path, "r", encoding="utf-8") as f:
                            content = f.read()
                        
                        ext = os.path.splitext(entry)[1].lower()
                        lang = ""
                        if ext == ".py":
                            lang = "python"
                        elif ext == ".json":
                            lang = "json"
                        elif ext == ".txt":
                            lang = "text"
                        elif ext == ".md":
                            lang = "markdown"
                            
                        source_content.append(f"### `{rel_path}`\n```{lang}\n{content}\n```\n")
                    except Exception as e:
                        source_content.append(f"### `{rel_path}`\nError reading file: {e}\n")

    collect_source(base_dir)
    
    # 3. Write final Markdown
    with open(output_file, "w", encoding="utf-8") as out:
        out.write("# SecureFlow Backend Codebase\n\n")
        out.write("## Folder Structure\n```\n")
        out.write(tree_str)
        out.write("\n```\n\n")
        out.write("## Source Code\n\n")
        out.write("\n".join(source_content))
        
    print(f"Successfully generated {output_file}")

if __name__ == "__main__":
    generate_codebase_md()
