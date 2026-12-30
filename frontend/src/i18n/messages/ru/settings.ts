import type { Russian } from "../../types";
import type { en } from "../settings";

/** Russian for messages/settings.ts: same keys, the four Russian plural forms. */
export const ru: Russian<typeof en> = {
  "settings.eyebrow": "Аккаунт",
  "settings.title": "Настройки",
  "settings.signedInAs": "Вы вошли как {email}",
  "settings.profile": "Профиль",
  "settings.displayName": "Отображаемое имя",
  "settings.aliases": "Ваши имена в партиях",
  "settings.aliasesPlaceholder": "например, magnus_fan, Иван Петров",
  "settings.aliasesHint":
    "Имена через запятую — так, как они записаны в ваших PGN. По ним ChessLens понимает, за какую сторону вы играли.",
  "settings.coaching": "Обучение",
  "settings.level.beginner.hint": "Простыми словами, по одной идее",
  "settings.level.intermediate.hint": "Конкретные варианты и планы",
  "settings.level.advanced.hint": "Плотно, с большим числом вариантов",
  "settings.board": "Доска",
  "settings.save": "Сохранить настройки",
  "settings.password": "Пароль",
  "settings.passwordLead": "После смены пароля вы выйдете на всех других устройствах.",
  "settings.currentPassword": "Текущий пароль",
  "settings.changePassword": "Сменить пароль",
  "settings.passwordChanged": "Пароль изменён",
  "settings.links": "Публичные ссылки",
  "settings.linksLead":
    "Партии закрыты. Эти ссылки показывают одну проанализированную партию только для чтения всем, у кого они есть. Выключение ссылки действует сразу.",
  "settings.noLinks": "Публичных ссылок нет. Создайте ссылку кнопкой «Поделиться» на странице партии.",
};
