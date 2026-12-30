import type { Russian } from "../../types";
import type { en } from "../auth";

/** Russian for messages/auth.ts: same keys, the four Russian plural forms. */
export const ru: Russian<typeof en> = {
  "auth.register.title": "Создайте аккаунт",
  "auth.register.lead": "Ваши партии видны только вам, пока вы сами не решите ими поделиться.",
  "auth.login.title": "С возвращением",
  "auth.login.lead": "Войдите, чтобы продолжить анализ своих партий.",
  "auth.passwordChanged": "Пароль изменён. Войдите с новым паролем.",
  "auth.name": "Имя",
  "auth.optional": "(необязательно)",
  "auth.email": "Электронная почта",
  "auth.password": "Пароль",
  "auth.forgot": "Забыли пароль?",
  "auth.passwordHint": "Не короче 10 символов и не из числа распространённых паролей.",
  "auth.createAccount": "Создать аккаунт",
  "auth.signIn": "Войти",
  "auth.haveAccount": "Уже есть аккаунт? <link>Войти</link>",
  "auth.newHere": "Впервые в ChessLens? <link>Создать аккаунт</link>",

  "forgot.title": "Сброс пароля",
  "forgot.lead": "Введите адрес, с которым вы регистрировались, и мы пришлём ссылку для нового пароля.",
  "forgot.leadSent": "Откройте ссылку из письма, чтобы задать новый пароль.",
  "forgot.checkInbox": "Проверьте почту.",
  "forgot.sent":
    "Если есть аккаунт с адресом <email>{email}</email>, письмо со ссылкой для сброса уже в пути. Ссылка работает один раз в течение часа. Письма нет через несколько минут? Проверьте папку «Спам» или запросите новую ссылку.",
  "forgot.another": "Указать другой адрес",
  "forgot.send": "Отправить ссылку",
  "forgot.backToSignIn": "Вернуться ко входу",

  "reset.requestNew": "Запросить новую ссылку",
  "reset.incomplete.title": "Ссылка неполная",
  "reset.incomplete.lead": "Откройте ссылку из письма ещё раз или запросите новую.",
  "reset.expired.title": "Ссылка больше не работает",
  "reset.title": "Новый пароль",
  "reset.lead": "После этого войдите с ним. На всех устройствах, где выполнен вход в ваш аккаунт, сеанс завершится.",
  "reset.newPassword": "Новый пароль",
  "reset.submit": "Сохранить новый пароль",
};
