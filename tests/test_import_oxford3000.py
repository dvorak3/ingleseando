import csv
import json
from pathlib import Path
import sqlite3
import tempfile
import unittest
import zipfile
import importlib.util


ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location(
    "import_oxford3000", ROOT / "scripts" / "import_oxford3000.py"
)
IMPORTER = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(IMPORTER)


class ImportOxford3000Tests(unittest.TestCase):
    def test_imports_notes_levels_audio_and_missing_words_as_b2(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            apkg_path = root / "deck.apkg"
            csv_path = root / "cefr.csv"
            output_path = root / "data" / "oxford3000.json"
            audio_dir = root / "public" / "audio" / "oxford3000"

            with csv_path.open("w", encoding="utf-8", newline="") as csv_file:
                writer = csv.DictWriter(csv_file, fieldnames=["headword", "pos", "CEFR"])
                writer.writeheader()
                writer.writerows([
                    {"headword": "apple", "pos": "noun", "CEFR": "A1"},
                    {"headword": "run", "pos": "verb", "CEFR": "A2"},
                    {"headword": "run", "pos": "noun", "CEFR": "B2"},
                ])

            database = root / "collection.anki21"
            connection = sqlite3.connect(database)
            connection.executescript("""
                CREATE TABLE col (models TEXT);
                CREATE TABLE notes (id INTEGER, guid TEXT, mid INTEGER, flds TEXT);
            """)
            models = {
                "1": {
                    "flds": [{"name": name} for name in (
                        "word", "definition", "irregularForms", "sentence", "translation"
                    )]
                }
            }
            connection.execute("INSERT INTO col VALUES (?)", (json.dumps(models),))
            connection.executemany(
                "INSERT INTO notes VALUES (?, ?, ?, ?)",
                [
                    (2, "run-guid", 1, "run [sound:run.mp3]\x1f1. (v.) Correr.\x1f\x1fI run.\x1fYo corro."),
                    (3, "unknown-guid", 1, "unknown [sound:unknown.mp3]\x1f1. (n.) Sin clasificar.\x1f\x1fUnknown.\x1fDesconocida."),
                    (1, "apple-guid", 1, "apple [sound:apple.mp3]\x1f1. (sus.) Manzana.\x1f\x1fAn apple.\x1fUna manzana."),
                ],
            )
            connection.commit()
            connection.close()

            with zipfile.ZipFile(apkg_path, "w") as archive:
                archive.write(database, "collection.anki21")
                archive.writestr("media", json.dumps({
                    "0": "apple.mp3",
                    "1": "run.mp3",
                    "2": "unknown.mp3",
                }))
                archive.writestr("0", b"apple-audio")
                archive.writestr("1", b"run-audio")
                archive.writestr("2", b"unknown-audio")

            summary = IMPORTER.importar(apkg_path, csv_path, output_path, audio_dir)
            document = json.loads(output_path.read_text(encoding="utf-8"))

            self.assertEqual(summary["cards"], 3)
            self.assertEqual(summary["audio_files"], 3)
            self.assertEqual([card["level"] for card in document["cards"]], ["A1", "A2", "B2"])
            self.assertEqual(document["cards"][0]["word"], "apple")
            self.assertEqual(document["cards"][0]["partOfSpeech"], "Sustantivo")
            self.assertEqual(document["cards"][1]["partOfSpeech"], "Verbo")
            self.assertIn("(Sustantivo) Manzana.", document["cards"][0]["definition"])
            self.assertIn("(Verbo) Correr.", document["cards"][1]["definition"])
            self.assertEqual(document["cards"][0]["audio"]["word"], [
                "audio/oxford3000/apple.mp3"
            ])
            self.assertEqual((audio_dir / "apple.mp3").read_bytes(), b"apple-audio")
            self.assertNotIn("[sound:", document["cards"][0]["word"])


if __name__ == "__main__":
    unittest.main()
