import ipaddress
import math
from typing import Optional
from fastapi import Request
from pymongo.database import Database


def get_client_ip(request: Request) -> str:
    """Extract real client IP, supporting reverse proxies via X-Forwarded-For."""
    forwarded_for = request.headers.get("X-Forwarded-For")
    if forwarded_for:
        return forwarded_for.split(",")[0].strip()
    real_ip = request.headers.get("X-Real-IP")
    if real_ip:
        return real_ip.strip()
    return request.client.host if request.client else "unknown"


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Compute great-circle distance between two GPS coordinates in kilometers."""
    r = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def check_ip_allowed(
    client_ip: str,
    db: Database,
    latitude: Optional[float] = None,
    longitude: Optional[float] = None,
) -> tuple[bool, Optional[str], Optional[str], Optional[float]]:
    """
    Verify whether client_ip matches any active allowed_ips rule OR GPS coordinates
    fall within any active rule's coverage radius (radius_km).
    Returns: (is_allowed, matched_rule, location_name, distance_km)
    """
    rules = list(db["allowed_ips"].find({"is_active": True}, {"_id": 0}))

    if latitude is not None and longitude is not None:
        for rule in rules:
            if rule.get("latitude") is not None and rule.get("longitude") is not None:
                dist = haversine_km(latitude, longitude, rule["latitude"], rule["longitude"])
                if dist <= (rule.get("radius_km") or 1.0):
                    return (
                        True,
                        f"Khu vực {rule['label']} (bán kính {rule.get('radius_km', 1.0)} km)",
                        rule["label"],
                        round(dist, 2),
                    )

    try:
        ip_obj = ipaddress.ip_address(client_ip)
    except ValueError:
        return False, None, None, None

    for rule in rules:
        try:
            network = ipaddress.ip_network(rule["cidr"].strip(), strict=False)
            if ip_obj in network:
                dist = None
                if (
                    latitude is not None
                    and longitude is not None
                    and rule.get("latitude") is not None
                    and rule.get("longitude") is not None
                ):
                    dist = round(
                        haversine_km(latitude, longitude, rule["latitude"], rule["longitude"]), 2
                    )
                return True, f"{rule['label']} ({rule['cidr']})", rule["label"], dist
        except ValueError:
            continue

    return False, None, None, None
