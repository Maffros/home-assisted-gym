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

## Installation über HACS

1. Öffne HACS in Home Assistant und wähle im Drei-Punkte-Menü
   **Benutzerdefinierte Repositories**.
2. Füge `https://github.com/Maffros/home-assisted-gym` hinzu und wähle als
   Kategorie **Integration**.
3. Bestätige mit **Hinzufügen** und installiere anschließend
   **Home Assisted Gym** aus HACS.
4. Starte Home Assistant neu und füge die Integration unter
   **Einstellungen → Geräte & Dienste** hinzu.

## Projektstruktur

```text
├── hacs.json
└── custom_components/
    └── home_assisted_gym/
        ├── __init__.py  # Integration einrichten und Sidebar-Panel registrieren
        ├── brand/
        │   └── icon.png # Integrationssymbol für Home Assistant und HACS
        ├── config_flow.py
        ├── const.py
        ├── manifest.json
        ├── static/
        │   └── home-assisted-gym.js
        ├── strings.json
        └── translations/
            └── de.json
```

## Entwicklungsziel

Der erste fachliche Ausbau soll Trainingspläne und deren Sessions abbilden. Die
Oberfläche wird primär über das Sidebar-Panel bereitgestellt. Die Integration
soll später Sessions an Cast-fähige Media-Player übertragen können; zusätzliche
Entitäten werden erst ergänzt, wenn konkrete Anwendungsfälle dafür feststehen.
