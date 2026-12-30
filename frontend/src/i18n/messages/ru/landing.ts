import type { Russian } from "../../types";
import type { en } from "../landing";

/** Russian for messages/landing.ts: same keys, the four Russian plural forms. */
export const ru: Russian<typeof en> = {
  "landing.account": "Аккаунт",
  "landing.openGames": "Открыть мои партии",
  "landing.signIn": "Войти",
  "landing.getStarted": "Начать",
  "landing.eyebrow": "Анализ шахматных партий",
  "landing.headline": "Смотрите дальше <accent>ходов.</accent>",
  "landing.lead":
    "ChessLens превращает PGN в проверенную движком историю вашей партии: где она переломилась, что вы упустили и каким было сильнейшее продолжение на самом деле.",
  "landing.analyse": "Разобрать партию",
  "landing.haveAccount": "У меня есть аккаунт",
  "landing.privacy": "Бесплатно и закрыто по умолчанию. Ничего не публикуется без вашего решения.",
  "landing.boardCaption": "Морфи, Париж 1858",
  "landing.checkmate": "Мат",

  "landing.step.import.title": "Импорт",
  "landing.step.import.body": "Вставьте PGN или перетащите файл из Lichess, Chess.com или любой шахматной программы.",
  "landing.step.analyse.title": "Анализ",
  "landing.step.analyse.body":
    "Stockfish оценивает каждую позицию. Прогресс настоящий, и анализ можно отменить в любой момент.",
  "landing.step.understand.title": "Понимание",
  "landing.step.understand.body":
    "Переходите между ключевыми моментами, сравнивайте варианты и узнайте, почему ход был важен.",

  "landing.features.title": "Для тех, кто хочет знать правду о своих партиях.",
  "landing.feature.engine.title": "Проверено движком, а не угадано",
  "landing.feature.engine.body":
    "Stockfish оценивает каждую позицию. Ошибки, лучшие ходы и точность определяет движок, а оценки с матом остаются матом.",
  "landing.feature.mistake.title": "Видна сама ошибка, а не только число",
  "landing.feature.mistake.body": "Сравните свой ход с ходом движка и посмотрите на доске сильнейший ответ соперника.",
  "landing.feature.timeline.title": "Одна шкала времени, всё синхронно",
  "landing.feature.timeline.body":
    "Доска, список ходов и график оценки двигаются вместе. Нажмите на график, чтобы перейти к переломному моменту.",
  "landing.feature.explore.title": "Проверьте любую идею",
  "landing.feature.explore.body":
    "Передвиньте фигуру, чтобы сыграть свой вариант. Stockfish сразу оценит новую позицию.",
  "landing.feature.coach.title": "Тренер, который опирается на факты",
  "landing.feature.coach.body":
    "Объяснения пишутся по данным движка и сверяются с ними. Невозможные или неподтверждённые утверждения отбрасываются.",
  "landing.feature.video.title": "Ваша партия как фильм",
  "landing.feature.video.body":
    "Соберите настоящее MP4-видео с ключевыми моментами — широкое, вертикальное или квадратное — и поделитесь им.",

  "landing.footer.tagline": "ChessLens — смотрите дальше ходов.",
  "landing.footer.credits": "Анализ: Stockfish (GPL-3.0) · Фигуры: Colin M.L. Burnett",
};
