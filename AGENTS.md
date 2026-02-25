# AGENTS.md

## Cursor Cloud specific instructions

### Project overview
BreadBot is a Python-based cryptocurrency trading bot that integrates with Alpaca (paper trading) and Infura (Ethereum). It is a single-service CLI application (`python main.py`), not a web server.

### Development environment
- **Python 3.12** (system default) works with all dependencies.
- Dependencies: `pip install -r requirements.txt` (also install `flake8` and `pytest` for dev tooling).
- A `.env` file **must** exist at the **repository root** (not inside `config/`). Copy from `config/.env_example`. The `load_dotenv()` call in `config/settings.py` searches the CWD, not the `config/` subdirectory.

### Running commands
- **Lint**: `python3 -m flake8 --max-line-length=120 .`
- **Tests**: `python3 -m pytest test_bot.py -v`
- **Run bot**: `python3 main.py`

### Known pre-existing code issues (do not attempt to fix unless asked)
1. `util/paper_exchange.py` is missing — imported by `bot.py` line 35 (`from util.paper_exchange import MockPaperExchange`). This blocks `bot.py` import, tests, and `main.py`.
2. `util/data_fetcher.py` uses incorrect import path: `from config import exchanges` — should be `from config.settings import EXCHANGES`.
3. `test_bot.py` imports `API_BASE_URL` and `API_KEY` from `config.settings`, but these symbols do not exist in `settings.py`.
4. `main.py` references undefined names `API_KEY` and `API_BASE_URL` (lines 41-42).

### Environment variables
All API keys (Alpaca, Infura, PayPal) are loaded from `.env` via `python-dotenv`. Without `GDATA_SYMBOLS` set, `settings.py` will crash on startup with `AttributeError: 'NoneType' object has no attribute 'split'`.
