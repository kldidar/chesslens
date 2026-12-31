import type { Russian } from "../../types";
import type { en } from "../design";

/** Russian for messages/design.ts: same keys. */
export const ru: Russian<typeof en> = {
  "design.title": "Дизайн-система",
  "design.lead":
    "Токены и компоненты, из которых собран каждый экран ChessLens. Цвета берутся из текущей темы: переключите оформление, чтобы сравнить Графит и Бумагу.",
  "design.contents": "На этой странице",
  "design.px": "{value} пкс",

  "design.colour.title": "Цвет",
  "design.colour.lead":
    "Роли, а не просто цвета: имя говорит, для чего цвет нужен. Цвета качества ходов появляются только как маленькие метки; смысл несут символ и слово.",
  "design.colour.surfaces": "Поверхности",
  "design.colour.lines": "Линии",
  "design.colour.text": "Текст",
  "design.colour.accent": "Акцент и фокус",
  "design.colour.states": "Состояния",
  "design.colour.quality": "Качество ходов",

  "design.type.title": "Шрифт",
  "design.type.lead":
    "Geologica для интерфейса, Literata для чтения, JetBrains Mono для ходов и чисел. Размеры заданы в rem и следуют настройке браузера читателя.",
  "design.type.sample": "Конь на f5 решает исход партии",
  "design.type.prose":
    "Семнадцатым ходом белые отдают ферзя, чтобы открыть линию «d». Любой ответ чёрных проигрывает: ладья ставит мат на d8, потому что слон с g5 закрывает поле отступления.",

  "design.space.title": "Отступы, скругления и глубина",
  "design.space.lead":
    "Отступы идут шагом 4 px и следуют смыслу: плотно внутри группы, шире между группами. Углы скруглены слегка, тень есть только у всплывающих слоёв.",
  "design.space.scale": "Шкала отступов",
  "design.space.radius": "Скругление углов",
  "design.space.depth": "Всплывающий слой",

  "design.buttons.title": "Кнопки",
  "design.buttons.lead":
    "Одно главное действие на экран. Остальное — второстепенные и тихие кнопки; опасная кнопка только для удаления.",
  "design.buttons.primary": "Анализировать",
  "design.buttons.secondary": "Поделиться",
  "design.buttons.quiet": "Отмена",
  "design.buttons.danger": "Удалить партию",
  "design.buttons.loading": "Сохранение",
  "design.buttons.disabled": "Недоступно",
  "design.buttons.flip": "Перевернуть доску",

  "design.fields.title": "Поля",
  "design.fields.lead":
    "Над каждым полем — подпись, под ним — одно сообщение. Ошибка заменяет подсказку и озвучивается вместе с полем.",
  "design.fields.name": "Отображаемое имя",
  "design.fields.nameHint": "Видно в партиях, которыми вы поделились.",
  "design.fields.email": "Эл. почта",
  "design.fields.emailError": "Введите адрес почты, например name@example.com.",
  "design.fields.notes": "Заметки",
  "design.fields.level": "Уровень объяснений",
  "design.fields.check": "Показывать стрелки движка",
  "design.fields.checkHint": "Стрелки лучшего хода и сильнейшего ответа.",

  "design.choice.title": "Выбор и навигация",
  "design.choice.lead":
    "Сегменты переключают настройку, вкладки — разные виды одного и того же. И то и другое управляется стрелками.",
  "design.choice.view": "Вид доски",
  "design.choice.position": "Позиция",
  "design.choice.best": "Лучший вариант",
  "design.choice.played": "Сыгранный вариант",
  "design.choice.tabs": "Разделы аналитики",
  "design.choice.overview": "Обзор",
  "design.choice.openings": "Дебюты",
  "design.choice.phases": "Стадии",
  "design.choice.panel": "Здесь, под тонкой линией, — содержимое выбранной вкладки.",

  "design.overlays.title": "Меню, подсказки и диалоги",
  "design.overlays.lead":
    "Тень есть только у всплывающих слоёв. Каждый закрывается клавишей Escape и возвращает фокус туда, откуда его открыли.",
  "design.overlays.menu": "Действия с партией",
  "design.overlays.rename": "Переименовать",
  "design.overlays.download": "Скачать PGN",
  "design.overlays.delete": "Удалить",
  "design.overlays.open": "Открыть диалог",
  "design.overlays.dialogTitle": "Удалить эту партию?",
  "design.overlays.dialogBody": "Вместе с ней удалятся анализы, видео и публичные ссылки. Это нельзя отменить.",

  "design.panels.title": "Панели",
  "design.panels.lead":
    "Панель — это область экрана: ступень поверхности и тонкая линия. Панели не вкладываются друг в друга; внутри панели группируйте отступами.",
  "design.panels.example": "Линии движка",
  "design.panels.body": "Глубина 22 · три линии. Действия панели находятся в её заголовке.",

  "design.badges.title": "Метки и качество ходов",
  "design.badges.lead":
    "Метки — с обводкой и короткие. Качество хода — это метка, символ и слово вместе, никогда не один только цвет.",
  "design.badges.neutral": "Не проанализирована",
  "design.badges.accent": "Идёт анализ",
  "design.badges.warning": "Критический",
  "design.badges.critical": "Ошибка",

  "design.feedback.title": "Отклик и состояния",
  "design.feedback.lead":
    "Загрузка не сдвигает раскладку, ошибка говорит, что случилось и что делать, пустое состояние ведёт к следующему шагу.",
  "design.feedback.info": "Анализ идёт на сервере, страницу можно закрыть.",
  "design.feedback.success": "Анализ завершён.",
  "design.feedback.warning": "Движок занят, поэтому это может занять больше времени, чем обычно.",
  "design.feedback.critical": "Анализ остановился, не дойдя до конца.",
  "design.feedback.progress": "Ход анализа",
  "design.feedback.emptyTitle": "Партий пока нет",
  "design.feedback.emptyBody": "Импортируйте PGN, чтобы начать.",
  "design.feedback.inline": "Это поле обязательно.",

  "design.board.title": "Доска",
  "design.board.lead":
    "Каждая тема показана со всем, что будет на ней: последним ходом, шахом, стрелкой движка и прицелом на изучаемом поле.",

  "design.chart.title": "Графики",
  "design.chart.lead":
    "У графиков свои роли: доля белых — светлой заливкой, чёрных — тёмной, базовая линия на равенстве, курсор — акцентом.",
  "design.chart.illustration": "Иллюстрация ролей графика, а не анализ.",

  "design.motion.title": "Движение",
  "design.motion.lead":
    "Движение подтверждает изменение и не украшает. При сокращённом движении все длительности равны нулю; ниже — значения, действующие сейчас.",
  "design.motion.fast": "Наведение, курсор и прицел, следующие за выбором",
  "design.motion.base": "Панели, меню и шкала оценки",
  "design.motion.slow": "Прицел, появляющийся в начале разбора",

  "design.mark.title": "Знак",
  "design.mark.lead":
    "Прицел линзы вокруг одного изучаемого поля. Меньше 40 px используется рисунок, выровненный по целым пикселям; набор иконок сайта создаётся из тех же фигур.",

  "design.layout.title": "Раскладка",
  "design.layout.lead": "Три класса экранов, одна колонка содержимого шириной не больше 1440 px и поля 16, 24 и 32 px.",
  "design.layout.breakpoints": "Точки перелома",
  "design.layout.widths": "Ширины",
  "design.layout.shortcut": "Следующий ход",
  "design.nav.title": "Навигация",
  "design.nav.lead":
    "Части рамки вокруг каждой страницы: где вы находитесь, путь назад, язык и оформление, и уведомления о том, что действие выполнено. При ширине меньше 768 px четыре раздела переезжают в панель вкладок внизу экрана.",
  "design.nav.breadcrumbs": "Путь к странице",
  "design.nav.demoGame": "Paul Morphy — Duke Karl / Count Isouard",
  "design.nav.switches": "Язык и оформление",
  "design.nav.account": "Меню аккаунта",
  "design.nav.demoName": "А. Игрок",
  "design.nav.demoEmail": "player@example.com",
  "design.nav.notices": "Уведомления",
  "design.nav.noticesLead":
    "Уведомление подтверждает то, что уже сделано, или сообщает, что часть действия не удалась. Оно никогда не единственное место, где видна ошибка формы: форма показывает её сама. Ошибки держатся девять секунд, остальное пять; наведение или фокус ставят таймер на паузу.",
  "design.nav.showNotice": "Показать уведомление",
  "design.nav.showError": "Показать ошибку",
  "design.nav.noticeText": "Партия удалена.",
};
