#!/usr/bin/env bash
set -e

WORKDIR="$1"
GITDIRLOC="$2"


echo "Prep python"
echo "set venv"
if [ -x ".venv/Scripts/python.exe" ]; then
    pythonexecutable=".venv/Scripts/python.exe"
elif [ -x ".venv/bin/python" ]; then
    pythonexecutable=".venv/bin/python"
else
    python -m venv .venv
    if [ -x ".venv/Scripts/python.exe" ]; then
        pythonexecutable=".venv/Scripts/python.exe"
    elif [ -x ".venv/bin/python" ]; then
        pythonexecutable=".venv/bin/python"
    else
        python -m venv .venv
        echo "No Python virtual environment found"
        exit 1
    fi
fi
echo "upd dependencies"
"$pythonexecutable" -m pip install -r requirements.txt
echo "done"
echo -
echo -

# GITGUI-OPTIONAL-DEPENDENCIES
echo "done"
echo -
echo -

"$pythonexecutable" "./gitgui_bundle.py" --program gitgui --working-tree "$WORKDIR" --git-directory-location "$GITDIRLOC"
