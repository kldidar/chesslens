import type { Russian } from "../../types";
import type { en } from "../sharing";

/** Russian for messages/sharing.ts: same keys, the four Russian plural forms. */
export const ru: Russian<typeof en> = {
  "share.title": "Поделиться анализом",
  "share.close": "Закрыть окно ссылок",
  "share.lead":
    "Ваши партии закрыты. По ссылке любой, у кого она есть, увидит эту партию, её анализ Stockfish и уже сохранённые объяснения тренера — только для чтения. Больше ничего из вашего аккаунта не видно, а ссылку можно выключить в любой момент.",
  "share.hideNames": "Скрыть имена игроков",
  "share.hideNamesHint": "Также скрывает турнир, место и тур.",
  "share.expires": "Срок действия ссылки",
  "share.expiry.never": "Бессрочно (пока не выключите)",
  "share.expiry.days": {
    one: "Через {count} день",
    few: "Через {count} дня",
    many: "Через {count} дней",
    other: "Через {count} дня",
  },
  "share.video": "Видео",
  "share.noVideo": "Без видео",
  "share.videoHidden": "В видео видны имена игроков, поэтому его нельзя прикрепить, пока имена скрыты.",
  "share.create": "Создать ссылку",
  "share.none": "У этой партии нет публичных ссылок. Она закрыта.",
  "share.active": "Активные ссылки ({count})",
  "share.link": "Публичная ссылка",
  "share.open": "Открыть публичную страницу в новой вкладке",
  "share.turnOff": "Выключить",
  "share.namesHidden": "Имена скрыты",
  "share.namesShown": "Имена видны",
  "share.withVideo": "с видео",
  "share.videoExpired": "видео удалено",
  "share.expired": "срок истёк",
  "share.expiresOn": "действует до {date}",
  "share.noExpiry": "бессрочно",
  "share.views": {
    one: "{count} просмотр",
    few: "{count} просмотра",
    many: "{count} просмотров",
    other: "{count} просмотра",
  },
  "share.created": "создана {when}",

  "public.banner": "Общий анализ · только чтение",
  "public.namesHidden": "Тот, кто поделился партией, скрыл имена игроков.",
  "public.noVideoSupport": "Ваш браузер не может воспроизвести это видео MP4.",
  "public.shortcuts": "Клавиши: ← → ход · Home/End · Пробел — проиграть · F — перевернуть",
  "public.loading": "Загружаем партию…",
  "public.gone": "Ссылка недоступна",
  "public.whatIs": "Что такое ChessLens?",
  "public.loadError": "Не удалось загрузить партию по ссылке",
  "share.revokedNotice": "Ссылка выключена и больше не открывает партию.",
};
