import pandas as pd

from app.services.research_engine import chronological_split


def test_chronological_split_never_mixes_future_rows():
    frame = pd.DataFrame(
        {
            "date": [f"2020-01-{day:02d}" for day in range(1, 21)]
            + [f"2020-02-{day:02d}" for day in range(1, 21)]
            + [f"2020-03-{day:02d}" for day in range(1, 21)],
            "rain_event": [0, 1] * 30,
        }
    )
    train, valid, test = chronological_split(frame)
    assert train["date"].max() < valid["date"].min()
    assert valid["date"].max() < test["date"].min()
    assert len(train) + len(valid) + len(test) == len(frame)
