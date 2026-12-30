import type { Russian } from "../../types";
import type { en } from "../import";

/** Russian for messages/import.ts: same keys, the four Russian plural forms. */
export const ru: Russian<typeof en> = {
  "import.eyebrow": "Импорт",
  "import.title": "Добавьте партию",
  "import.lead":
    "Вставьте текст PGN или загрузите файл .pgn. В файле может быть до 50 партий — вы выберете, какие оставить.",
  "import.method": "Способ импорта",
  "import.paste": "Вставить PGN",
  "import.upload": "Загрузить файл",
  "import.pgnText": "Текст PGN",
  "import.preview": "Показать партии",
  "import.sample": "Взять пример партии",
  "import.drop": "Перетащите сюда файл .pgn",
  "import.or": "или",
  "import.choose": "Выбрать файл",
  "import.file": "Файл PGN",
  "import.fileNote": "До 1 МБ · файл только читается и никогда не выполняется",
  "import.error.empty": "Сначала вставьте PGN.",
  "import.error.textTooLarge": "Этот PGN больше 1 МБ. Разделите его на файлы поменьше.",
  "import.error.fileType": "Выберите файл .pgn или .txt.",
  "import.error.fileTooLarge": "Этот файл больше 1 МБ. Разделите его на файлы поменьше.",
  "import.error.expired": "Импорт не найден или устарел. Загрузите PGN ещё раз.",
  "import.found": {
    one: "Найдена {count} партия",
    few: "Найдено {count} партии",
    many: "Найдено {count} партий",
    other: "Найдено {count} партии",
  },
  "import.foundIn": {
    one: "В файле {file} найдена {count} партия",
    few: "В файле {file} найдено {count} партии",
    many: "В файле {file} найдено {count} партий",
    other: "В файле {file} найдено {count} партии",
  },
  "import.importable": "можно импортировать: {count}",
  "import.startOver": "Начать заново",
  "import.truncated": {
    one: "Показана только первая {count} партия. Разделите большие сборники на несколько файлов.",
    few: "Показаны только первые {count} партии. Разделите большие сборники на несколько файлов.",
    many: "Показаны только первые {count} партий. Разделите большие сборники на несколько файлов.",
    other: "Показаны только первые {count} партии. Разделите большие сборники на несколько файлов.",
  },
  "import.list": "Партии в этом PGN",
  "import.plies": {
    one: "{count} полуход",
    few: "{count} полухода",
    many: "{count} полуходов",
    other: "{count} полухода",
  },
  "import.valid": "Корректна",
  "import.invalid": "Нельзя импортировать",
  "import.autoAnalyse": "Сразу проанализировать в Stockfish",
  "import.singleOnly": "(только для одной партии)",
  "import.commitNone": "Импортировать партии",
  "import.commit": {
    one: "Импортировать {count} партию",
    few: "Импортировать {count} партии",
    many: "Импортировать {count} партий",
    other: "Импортировать {count} партии",
  },
};
