import type { Russian } from "../../types";
import type { en } from "../library";

/** Russian for messages/library.ts: same keys, the four Russian plural forms. */
export const ru: Russian<typeof en> = {
  "library.title": "Ваши партии",
  "library.import": "Импорт PGN",
  "library.search": "Поиск партий",
  "library.searchPlaceholder": "Игрок, турнир или дебют",
  "library.loadError": "Не удалось загрузить партии",
  "library.empty.title": "Партий пока нет",
  "library.empty.body":
    "Вставьте PGN или загрузите файл, выгруженный из Lichess, Chess.com или любой шахматной программы.",
  "library.empty.action": "Импортировать первую партию",
  "library.noMatch": "Нет партий по запросу «{query}».",
  "library.list": "Партии",
  "library.pagination": "Страницы",
  "library.previous": "Предыдущая страница",
  "library.next": "Следующая страница",
  "library.page": "Страница {page} из {pages}",
  "library.moves": { one: "{count} ход", few: "{count} хода", many: "{count} ходов", other: "{count} хода" },
  "library.notAnalysed": "Без анализа",
  "library.analysed": "Анализ готов",
  "library.analysedAccuracy": "Анализ готов · точность {accuracy}",
  "library.queued": "В очереди",
  "library.analysing": "Анализ {percent}",
  "library.delete": "Удалить партию",
  "library.deleteGame": "Удалить партию {white} — {black}",
  "library.deleteConfirm": "Удалить партию {white} — {black}? Её анализ тоже будет удалён.",
  "library.deleted": "Партия {white} — {black} удалена.",
};
