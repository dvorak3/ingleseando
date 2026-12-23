#!/usr/bin/env python3
"""Import an Anki package and assign CEFR levels from a vocabulary-profile CSV."""

import argparse
import csv
import html
from html.parser import HTMLParser
import json
import os
from pathlib import Path
import re
import shutil
import sqlite3
import tempfile
import unicodedata
from urllib.parse import quote
import zipfile


ROOT = Path(__file__).resolve().parents[1]
DEFAULT_APKG = ROOT / "The_Oxford_3000_with_Audio_EN-ES.apkg"
DEFAULT_CSV = ROOT / "cefrj-vocabulary-profile-1.5.csv"
DEFAULT_JSON = ROOT / "data" / "oxford3000.json"
DEFAULT_AUDIO_DIR = ROOT / "public" / "audio" / "oxford3000"
LEVEL_ORDER = {"A1": 0, "A2": 1, "B1": 2, "B2": 3}
SOUND_RE = re.compile(r"\[sound:([^\]]+)\]", re.IGNORECASE)
POS_CODES = {
    "art": "determiner",
    "det": "determiner",
    "v": "verb",
    "sus": "noun",
    "adj": "adjective",
    "adj. posesivo": "adjective",
    "prep": "preposition",
    "adv": "adverb",
    "pron": "pronoun",
    "conj": "conjunction",
    "num": "number",
    "interj": "interjection",
    "mod": "modal auxiliary",
    "be": "be-verb",
    "do": "do-verb",
    "have": "have-verb",
}
POS_LABELS_ES = {
    "art": "Artículo",
    "det": "Determinante",
    "v": "Verbo",
    "sus": "Sustantivo",
    "adj": "Adjetivo",
    "adj. posesivo": "Adjetivo posesivo",
    "prep": "Preposición",
    "adv": "Adverbio",
    "pron": "Pronombre",
    "conj": "Conjunción",
    "num": "Número",
    "interj": "Interjección",
    "mod": "Verbo modal",
    "be": "Verbo be",
    "do": "Verbo do",
    "have": "Verbo have",
}


class TextoVisible(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.partes = []

    def handle_starttag(self, tag, _attrs):
        if tag.lower() in {"br", "div", "p", "li"}:
            self.partes.append("\n")

    def handle_endtag(self, tag):
        if tag.lower() in {"div", "p", "li"}:
            self.partes.append("\n")

    def handle_data(self, data):
        self.partes.append(data)


def texto_limpio(valor):
    sin_audio = SOUND_RE.sub("", valor).replace("\x00", "")
    parser = TextoVisible()
    parser.feed(sin_audio)
    parser.close()
    lineas = [" ".join(linea.split()) for linea in "".join(parser.partes).splitlines()]
    return "\n".join(linea for linea in lineas if linea).strip()


def normalizar(valor):
    return " ".join(unicodedata.normalize("NFKC", valor).casefold().split())


def cargar_perfil_csv(ruta):
    perfil = {}
    with ruta.open(encoding="utf-8-sig", newline="") as archivo:
        lector = csv.DictReader(archivo)
        if not lector.fieldnames or not {"headword", "CEFR"}.issubset(lector.fieldnames):
            raise ValueError("El CSV debe contener las columnas headword y CEFR.")
        tiene_pos = "pos" in lector.fieldnames
        for fila in lector:
            headword = normalizar(fila.get("headword") or "")
            nivel = (fila.get("CEFR") or "").strip().upper()
            if not headword or nivel not in LEVEL_ORDER:
                continue
            pos = (fila.get("pos") or "").strip().casefold() if tiene_pos else ""
            perfil.setdefault(headword, []).append((nivel, pos))
    if not perfil:
        raise ValueError("El CSV no contiene entradas CEFR válidas.")
    return perfil


def nivel_de_tarjeta(palabra, definicion, perfil):
    headword = normalizar(palabra)
    entradas = perfil.get(headword, [])
    if not entradas:
        return "B2", "fallback"

    coincidencia_pos = re.search(r"\(([^)]+)\)", definicion)
    codigo_pos = coincidencia_pos.group(1).strip().rstrip(".").casefold() if coincidencia_pos else ""
    pos = POS_CODES.get(codigo_pos, codigo_pos)
    con_pos = [nivel for nivel, pos_csv in entradas if pos and pos_csv == pos]
    candidatas = con_pos or [nivel for nivel, _pos_csv in entradas]
    return min(candidatas, key=LEVEL_ORDER.get), "pos" if con_pos else "headword"


def parte_del_discurso(definicion):
    coincidencia = re.search(r"\(([^)]+)\)", definicion)
    if not coincidencia:
        return ""
    codigo = coincidencia.group(1).strip().rstrip(".").casefold()
    return POS_LABELS_ES.get(codigo, codigo.capitalize())


def expandir_categorias_definicion(definicion):
    def reemplazar(coincidencia):
        codigo = coincidencia.group(1).strip().rstrip(".").casefold()
        etiqueta = POS_LABELS_ES.get(codigo)
        return f"({etiqueta})" if etiqueta else coincidencia.group(0)

    return re.sub(r"\(([^)]+)\)", reemplazar, definicion)


def nombre_audio_seguro(nombre):
    if (
        not nombre
        or Path(nombre).name != nombre
        or "/" in nombre
        or "\\" in nombre
        or nombre in {".", ".."}
    ):
        raise ValueError(f"Nombre de audio no seguro dentro del archivo: {nombre!r}")
    return nombre


def copiar_audio(paquete, clave, destino):
    destino.parent.mkdir(parents=True, exist_ok=True)
    temp_path = None
    try:
        with tempfile.NamedTemporaryFile(dir=destino.parent, delete=False) as temporal:
            temp_path = Path(temporal.name)
            with paquete.open(clave) as origen:
                shutil.copyfileobj(origen, temporal)
        os.replace(temp_path, destino)
    finally:
        if temp_path and temp_path.exists():
            temp_path.unlink()


def importar(apkg_path, csv_path, json_path, audio_dir):
    perfil = cargar_perfil_csv(csv_path)
    json_path.parent.mkdir(parents=True, exist_ok=True)
    audio_dir.mkdir(parents=True, exist_ok=True)

    resumen = {"A1": 0, "A2": 0, "B1": 0, "B2": 0}
    metodo_nivel = {"pos": 0, "headword": 0, "fallback": 0}
    with zipfile.ZipFile(apkg_path) as paquete:
        miembros = set(paquete.namelist())
        nombre_db = next(
            (nombre for nombre in ("collection.anki21", "collection.anki2") if nombre in miembros),
            None,
        )
        if not nombre_db or "media" not in miembros:
            raise ValueError("El APKG debe contener collection.anki21/anki2 y media.")

        mapa_media = json.loads(paquete.read("media"))
        nombre_a_clave = {}
        for clave, valor in mapa_media.items():
            nombre = nombre_audio_seguro(valor)
            if nombre in nombre_a_clave:
                raise ValueError(f"Nombre de audio duplicado en media: {nombre}")
            if clave not in miembros:
                raise ValueError(f"Falta el archivo de audio numerado {clave}.")
            nombre_a_clave[nombre] = clave

        with tempfile.NamedTemporaryFile(suffix=".anki") as temporal_db:
            temporal_db.write(paquete.read(nombre_db))
            temporal_db.flush()
            conexion = sqlite3.connect(f"file:{temporal_db.name}?mode=ro", uri=True)
            try:
                columnas = {fila[1] for fila in conexion.execute("PRAGMA table_info(notes)")}
                if not {"id", "guid", "mid", "flds"}.issubset(columnas):
                    raise ValueError("La tabla notes no tiene el esquema esperado.")
                modelos = json.loads(conexion.execute("SELECT models FROM col LIMIT 1").fetchone()[0])
                notas = conexion.execute(
                    "SELECT id, guid, mid, flds FROM notes ORDER BY id"
                ).fetchall()
            finally:
                conexion.close()

        tarjetas = []
        audios_copiados = set()
        for indice, (note_id, guid, model_id, campos_raw) in enumerate(notas):
            modelo = modelos.get(str(model_id))
            if not modelo:
                raise ValueError(f"No se encontró el modelo de la nota {note_id}.")
            nombres_campos = [campo["name"] for campo in modelo.get("flds", [])]
            campos = campos_raw.split("\x1f")
            if len(campos) != len(nombres_campos):
                raise ValueError(f"Cantidad de campos inválida en la nota {note_id}.")
            valores = dict(zip(nombres_campos, campos))
            if not {"word", "definition", "sentence", "translation"}.issubset(valores):
                raise ValueError("El modelo Anki no incluye los campos de vocabulario requeridos.")

            palabra = texto_limpio(valores["word"])
            definicion = texto_limpio(valores["definition"])
            nivel, metodo = nivel_de_tarjeta(palabra, definicion, perfil)
            resumen[nivel] += 1
            metodo_nivel[metodo] += 1
            audio = {}
            for campo, valor in valores.items():
                referencias = SOUND_RE.findall(valor)
                if not referencias:
                    continue
                rutas = []
                for referencia in referencias:
                    nombre = nombre_audio_seguro(referencia)
                    clave_media = nombre_a_clave.get(nombre)
                    if clave_media is None:
                        raise ValueError(f"No se encontró {nombre} en el índice media.")
                    destino = audio_dir / nombre
                    if clave_media not in audios_copiados:
                        copiar_audio(paquete, clave_media, destino)
                    audios_copiados.add(clave_media)
                    rutas.append(f"audio/oxford3000/{quote(nombre, safe='')}")
                audio[campo] = rutas

            tarjeta = {
                "id": str(guid),
                "word": palabra,
                "partOfSpeech": parte_del_discurso(definicion),
                "definition": expandir_categorias_definicion(definicion),
                "irregularForms": texto_limpio(valores.get("irregularForms", "")),
                "sentence": texto_limpio(valores["sentence"]),
                "translation": texto_limpio(valores["translation"]),
                "level": nivel,
                "audio": audio,
            }
            tarjetas.append(tarjeta)

    tarjetas.sort(key=lambda tarjeta: LEVEL_ORDER[tarjeta["level"]])
    documento = {
        "schemaVersion": 1,
        "deckId": "oxford3000",
        "name": "Oxford 3000",
        "levels": ["A1", "A2", "B1", "B2"],
        "unlockMatureThreshold": 0.9,
        "cefrSource": {
            "name": "CEFR-J Vocabulary Profile v1.5",
            "file": csv_path.name,
            "license": "CC BY-SA 4.0",
            "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0/",
            "matching": "headword and part of speech; ambiguous matches use the earliest CEFR level",
            "unmatchedLevel": "B2",
        },
        "cards": tarjetas,
    }
    temporal_json = json_path.with_suffix(json_path.suffix + ".tmp")
    try:
        temporal_json.write_text(
            json.dumps(documento, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
        os.replace(temporal_json, json_path)
    finally:
        if temporal_json.exists():
            temporal_json.unlink()

    return {
        "cards": len(tarjetas),
        "audio_files": len(audios_copiados),
        "levels": resumen,
        "level_matching": metodo_nivel,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apkg", type=Path, default=DEFAULT_APKG)
    parser.add_argument("--cefr-csv", type=Path, default=DEFAULT_CSV)
    parser.add_argument("--output", type=Path, default=DEFAULT_JSON)
    parser.add_argument("--audio-dir", type=Path, default=DEFAULT_AUDIO_DIR)
    args = parser.parse_args()
    resumen = importar(args.apkg, args.cefr_csv, args.output, args.audio_dir)
    print(json.dumps(resumen, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
