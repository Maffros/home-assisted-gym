# Home Assisted Gym

Home Assisted Gym ist eine Home-Assistant-Integration für Trainingspläne und
geführte Trainingssessions. Die Integration soll über einen eigenen Eintrag in
der Home-Assistant-Seitenleiste bedienbar sein. Eine Übertragung laufender
Sessions auf Cast-TVs ist als späteres Ziel vorgesehen.

## Aktueller Stand

Das Projekt enthält das Grundgerüst einer benutzerdefinierten Home-Assistant-
Integration mit einem leeren Sidebar-Panel. Trainingspläne, Session-Abläufe,
Cast-Unterstützung und zusätzliche Home-Assistant-Entitäten sind noch nicht
implementiert.

## Installation für die Entwicklung

1. Kopiere `custom_components/home_assisted_gym` in das Verzeichnis
   `custom_components` deiner Home-Assistant-Konfiguration.
2. Starte Home Assistant neu.
3. Füge **Home Assisted Gym** unter **Einstellungen → Geräte & Dienste** hinzu.

Nach dem Einrichten erscheint das Panel **Training** in der Seitenleiste.

## Projektstruktur

```text
custom_components/home_assisted_gym/
├── __init__.py          # Integration einrichten und Sidebar-Panel registrieren
├── config_flow.py       # Einrichtung über die Home-Assistant-Oberfläche
├── const.py             # Integrationskonstanten
├── manifest.json        # Home-Assistant-Metadaten
├── static/
│   └── home-assisted-gym.js
├── strings.json         # Standardtexte für den Einrichtungsdialog
└── translations/
    └── de.json          # Deutsche Texte
```

## Entwicklungsziel

Der erste fachliche Ausbau soll Trainingspläne und deren Sessions abbilden. Die
Oberfläche wird primär über das Sidebar-Panel bereitgestellt. Die Integration
soll später Sessions an Cast-fähige Media-Player übertragen können; zusätzliche
Entitäten werden erst ergänzt, wenn konkrete Anwendungsfälle dafür feststehen.
