@ECHO OFF
SETLOCAL

IF EXIST ".venv\Scripts\python.exe" GOTO venv_ready

python -m venv .venv
IF NOT EXIST ".venv\Scripts\python.exe" (
    ECHO No Python virtual environment found
    PAUSE
    EXIT /B 1
)

:venv_ready
SET "PYEXE=.venv\Scripts\python.exe"

ECHO updating dependencies
"%PYEXE%" -m pip install -r requirements.txt
IF ERRORLEVEL 1 (
    ECHO Error installing dependencies!
    PAUSE
    EXIT /B 1
)
ECHO done
ECHO -
ECHO -

REM GITGUI-OPTIONAL-DEPENDENCIES

ECHO done
ECHO -
ECHO -
