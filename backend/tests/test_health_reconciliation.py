def test_health_does_not_expose_hardcoded_consolidation_totals(metrics_data):
    response = metrics_data.get("/api/health")
    assert response.status_code == 200
    assert "consolidation" not in response.json()

    data_health = metrics_data.get("/api/data-health")
    assert data_health.status_code == 200
    assert "consolidation" not in data_health.json()
