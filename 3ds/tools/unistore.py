#!/usr/bin/env python3
"""UniStore para Universal-Updater: desde la consola se instala / actualiza el .cia sin PC.
Uso: unistore.py <version> <revision> <salida>"""
import json, sys, datetime
ver, rev, out = sys.argv[1], int(sys.argv[2]), sys.argv[3]
RAW = 'https://raw.githubusercontent.com/guyvrush/Proceduball/n3ds-builds/out/'
today = datetime.date.today().isoformat()

def entry(title, name, desc):
    return {
        'info': {
            'title': title, 'author': 'guyvrush', 'description': desc,
            'category': ['game'], 'console': ['3DS'], 'version': ver,
            'last_updated': today, 'license': 'Todos los derechos reservados',
        },
        name + '.cia': [
            {'type': 'downloadFile', 'file': RAW + name + '.cia', 'output': 'sdmc:/cias/' + name + '.cia',
             'message': 'Descargando ' + title + ' ' + ver + '...'},
            {'type': 'installCia', 'file': 'sdmc:/cias/' + name + '.cia', 'message': 'Instalando...'},
            {'type': 'deleteFile', 'file': 'sdmc:/cias/' + name + '.cia'},
        ],
        name + '.3dsx': [
            {'type': 'downloadFile', 'file': RAW + name + '.3dsx', 'output': 'sdmc:/3ds/' + name + '.3dsx',
             'message': 'Descargando ' + title + ' ' + ver + '...'},
        ],
    }

store = {
    'storeInfo': {
        'title': 'Procedu Ball', 'author': 'guyvrush',
        'description': 'El juego del Pérgola de Melilla. Beta y demo para New 3DS.',
        'url': RAW + 'proceduball.unistore', 'file': 'proceduball.unistore',
        'version': 3, 'revision': rev,
    },
    'storeContent': [
        entry('Procedu Ball BETA', 'proceduball-beta', 'Versión beta: todos los actos y selector de niveles.'),
        entry('ProceduBall demo', 'proceduball-demo', 'Demo oficial: el primer acto.'),
    ],
}
json.dump(store, open(out, 'w'), ensure_ascii=False, indent=1)
print('unistore', ver, rev)
