# forecast_service.py
# Small wrapper to fetch yearly NDVI series for a GeoJSON AOI using Google Earth Engine.
# Requires: privat_key.json (service account JSON) in repo root (or pass path to init_ee).

import os
import json
import ee
from typing import Dict, Any, List


_EE_INITIALIZED = False

CACHE_DIR = "ndvi_cache"
os.makedirs(CACHE_DIR, exist_ok=True)

import hashlib

def _cache_key(geojson: Dict[str, Any], start_year: int, end_year: int) -> str:
    """Deterministic cache filename for a given AOI + year range."""
    geo_str = json.dumps(geojson, sort_keys=True)
    h = hashlib.md5(geo_str.encode("utf-8")).hexdigest()
    return os.path.join(CACHE_DIR, f"{h}_{start_year}_{end_year}.json")



def init_ee(key_path: str = "privat_key.json"):
    """
    Initialize Earth Engine using a service account key JSON.
    Raises FileNotFoundError if key missing.
    """
    global _EE_INITIALIZED
    if _EE_INITIALIZED:
        return

    if not os.path.exists(key_path):
        raise FileNotFoundError(f"Earth Engine key file not found at: {key_path}")

    with open(key_path, "r", encoding="utf-8") as f:
        key_data = json.load(f)

    service_account = key_data.get("client_email")
    if not service_account:
        raise RuntimeError("privat_key.json is missing 'client_email'")

    # ServiceAccountCredentials from earthengine-api
    credentials = ee.ServiceAccountCredentials(service_account, key_path)
    ee.Initialize(credentials)
    _EE_INITIALIZED = True


def _make_ee_geometry(geojson: Dict[str, Any]):
    """
    Accepts a GeoJSON Feature / FeatureCollection / Geometry dict and returns an ee.Geometry.
    """
    t = geojson.get("type", "").lower()
    if t == "featurecollection":
        return ee.FeatureCollection(geojson).geometry()
    if t == "feature":
        return ee.Feature(geojson).geometry()
    # otherwise assume it's a Geometry (Polygon, etc.)
    return ee.Geometry(geojson)

def get_ndvi_series_for_geojson(geojson: Dict[str, Any], start_year: int = 2015, end_year: int = 2025,
                                collection: str = "COPERNICUS/S2_SR") -> Dict[str, List]:
    """
    Returns {"years": [...], "values": [...]} where values are mean NDVI for each year.
    Uses cache if available.
    """
    init_ee()  # may raise if key missing

    if start_year > end_year:
        start_year, end_year = end_year, start_year

    # 🔹 Check cache
    cache_path = _cache_key(geojson, start_year, end_year)
    if os.path.exists(cache_path):
        with open(cache_path, "r") as f:
            return json.load(f)

    geom = _make_ee_geometry(geojson)

    years = []
    values = []

    for year in range(start_year, end_year + 1):
        years.append(year)
        try:
            start_date = ee.Date.fromYMD(year, 1, 1)
            end_date = ee.Date.fromYMD(year, 12, 31)

            col = ee.ImageCollection(collection).filterDate(start_date, end_date).filterBounds(geom)
            def add_ndvi(img):
                nd = img.normalizedDifference(["B8", "B4"]).rename("NDVI")
                return img.addBands(nd)
            ndvi_col = col.map(add_ndvi).select("NDVI")

            mean_img = ndvi_col.mean()
            mean_dict = mean_img.reduceRegion(
                reducer=ee.Reducer.mean(),
                geometry=geom,
                scale=30,
                maxPixels=1e13,
                bestEffort=True
            )
            ndvi_val = mean_dict.get("NDVI")
            val = None
            try:
                val = ndvi_val.getInfo()
            except Exception:
                val = None

            values.append(round(float(val), 3) if val is not None else None)
        except Exception:
            values.append(None)

    result = {"years": years, "values": values}

    # 🔹 Save to cache
    with open(cache_path, "w") as f:
        json.dump(result, f)

    return result
