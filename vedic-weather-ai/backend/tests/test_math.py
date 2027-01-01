from app.services.mathutil import angular_separation, angular_velocity, brier_score, unwrap_longitudes


def test_angular_separation_wraps_around_zero():
    assert angular_separation(10, 350) == 20
    assert angular_separation(0, 180) == 180


def test_unwrap_and_velocity_across_boundary():
    unwrapped = unwrap_longitudes([359.0, 1.0, 3.0])
    assert unwrapped[1] > unwrapped[0]
    assert abs(angular_velocity(359.0, 1.0, 1.0) - 2.0) < 1e-9


def test_brier_score_perfect_and_wrong():
    assert brier_score([1.0, 0.0], [1, 0]) == 0.0
    assert brier_score([0.0, 1.0], [1, 0]) == 1.0
