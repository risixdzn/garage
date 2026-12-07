"""Writes the SideStore (AltStore-format) source that lists the latest build.

  python3 sidestore_source.py BASE_URL VERSION BUILD FOLDER_WITH_Garage.ipa
"""
import datetime, json, os, sys

base, version, build, folder = sys.argv[1:5]
size = os.path.getsize(os.path.join(folder, "Garage.ipa"))
now = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
print(json.dumps({
    "name": "Garage",
    "identifier": "io.github.risixdzn.garage.source",
    "iconURL": f"{base}/icon.png",
    "apps": [{
        "name": "Garage",
        "bundleIdentifier": "io.github.risixdzn.garage",
        "developerName": "risixdzn",
        "subtitle": "Seus carros, mods e gastos.",
        "localizedDescription": "Seus carros, modificações, gastos, quilometragem e fotos.",
        "iconURL": f"{base}/icon.png",
        "tintColor": "3A3A40",
        "category": "utilities",
        "versions": [{
            "version": version,
            "buildVersion": build,
            "date": now,
            "localizedDescription": f"Build {build}",
            "downloadURL": f"{base}/Garage.ipa?b={build}",
            "size": size,
            "minOSVersion": "26.0",
        }],
        "appPermissions": {"entitlements": [], "privacy": {
            "NSCameraUsageDescription": "Para tirar fotos dos seus carros e peças.",
            "NSPhotoLibraryUsageDescription": "Para adicionar fotos dos seus carros e peças.",
        }},
    }],
    "news": [],
}, ensure_ascii=False, indent=2))
