#!/usr/bin/env python3
"""Import the English irregular verbs Anki package into the web deck format."""

import json
from pathlib import Path
import re
import sqlite3
import tempfile
import zipfile


ROOT = Path(__file__).resolve().parents[1]
DEFAULT_APKG = ROOT / "English_Irregular_Verbs_English_-_Espaol_140.apkg"
DEFAULT_JSON = ROOT / "data" / "irregular-verbs.json"
DEFAULT_AUDIO_DIR = ROOT / "public" / "audio" / "irregular-verbs"
SOUND_RE = re.compile(r"\[sound:([^\]]+)\]", re.IGNORECASE)
FIELD_NAMES = (
    "Palabra",
    "audio_de_la_palabra",
    "Pasado",
    "audio_del_pasado",
    "Participio",
    "audio_del_participio",
    "Definición",
    "Ejemplo de frase",
    "audio_de_la_frase",
    "Traducción",
    "Palabra en forma de frase",
    "Índice de ordenación",
)


def extract_sound(value):
    match = SOUND_RE.search(value or "")
    return match.group(1) if match else None


def read_deck(apkg_path):
    with zipfile.ZipFile(apkg_path) as archive:
        media = json.loads(archive.read("media"))
        database_name = next(
            name for name in ("collection.anki21", "collection.anki2")
            if name in archive.namelist()
        )
        with tempfile.TemporaryDirectory() as temporary_directory:
            database_path = Path(temporary_directory) / database_name
            database_path.write_bytes(archive.read(database_name))
            connection = sqlite3.connect(database_path)
            try:
                notes = connection.execute(
                    "SELECT flds FROM notes ORDER BY id"
                ).fetchall()
            finally:
                connection.close()

        cards = []
        referenced_media = set()
        for (fields_string,) in notes:
            fields = fields_string.split("\x1f")
            if len(fields) != len(FIELD_NAMES):
                raise ValueError(
                    f"Expected {len(FIELD_NAMES)} note fields, got {len(fields)}"
                )
            note = dict(zip(FIELD_NAMES, fields))
            audio_fields = {
                name: extract_sound(note[name])
                for name in (
                    "audio_de_la_palabra",
                    "audio_del_pasado",
                    "audio_del_participio",
                    "audio_de_la_frase",
                )
            }
            referenced_media.update(name for name in audio_fields.values() if name)
            try:
                order = int(note["Índice de ordenación"])
            except ValueError as error:
                raise ValueError("Invalid irregular verb ordering index") from error

            def audio_path(field_name):
                filename = audio_fields[field_name]
                if not filename:
                    return []
                number = next(
                    (key for key, mapped_name in media.items() if mapped_name == filename),
                    None,
                )
                if number is None:
                    raise ValueError(f"Audio is missing from media map: {filename}")
                return [f"audio/irregular-verbs/{filename}"]

            cards.append({
                "_order": order,
                "word": note["Palabra"],
                "translation": note["Traducción"],
                "definition": note["Definición"],
                "irregularForms": " / ".join(
                    form for form in (
                        f'{note["Pasado"]} (pasado)' if note["Pasado"] else "",
                        f'{note["Participio"]} (participio)' if note["Participio"] else "",
                    ) if form
                ),
                "past": note["Pasado"],
                "participle": note["Participio"],
                "sentence": note["Ejemplo de frase"],
                "audio": {
                    "word": audio_path("audio_de_la_palabra"),
                    "past": audio_path("audio_del_pasado"),
                    "participle": audio_path("audio_del_participio"),
                    "sentence": audio_path("audio_de_la_frase"),
                },
            })

    cards.sort(key=lambda card: card.pop("_order"))
    missing = referenced_media - set(media.values())
    if missing:
        raise ValueError(f"Audio missing from media map: {sorted(missing)}")
    return cards, media, referenced_media


def import_deck(apkg_path=DEFAULT_APKG, json_path=DEFAULT_JSON, audio_dir=DEFAULT_AUDIO_DIR):
    cards, media, referenced_media = read_deck(apkg_path)
    with zipfile.ZipFile(apkg_path) as archive:
        for filename in referenced_media:
            number = next(
                key for key, mapped_name in media.items() if mapped_name == filename
            )
            destination = audio_dir / Path(filename).name
            destination.parent.mkdir(parents=True, exist_ok=True)
            destination.write_bytes(archive.read(number))

    json_path.parent.mkdir(parents=True, exist_ok=True)
    json_path.write_text(
        json.dumps({
            "deckId": "English_Irregular_verbs",
            "deckName": "English Irregular Verbs",
            "schemaVersion": 1,
            "cards": cards,
        }, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    return len(cards), len(referenced_media)


if __name__ == "__main__":
    count_cards, count_audio = import_deck()
    print(f"Imported {count_cards} irregular verbs and {count_audio} audio files.")
