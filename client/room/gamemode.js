// Диагностический режим. Проверяет два утверждения:
//   1. player.Properties.ClientVersion показывает версию клиента игрока (с 1.805);
//   2. typeof видит API того устройства, где выполняется код, а не API хозяина комнаты.
//
// Итог виден в трёх местах:
//   - окно на КАЖДОМ устройстве, когда кто-то выбирает или меняет команду (msg.Show работает локально);
//   - подсказка вверху экрана (пишет хозяин);
//   - столбец «Версия» в таблице игроков (пишет хозяин).
import * as api from 'pixel_combats/room'; // через * : у старого клиента нет новых имён, и это не должно ломать импорт
import { Color, DisplayValueHeader } from 'pixel_combats/basic';

const Teams = api.Teams;
const Players = api.Players;
const Properties = api.Properties;

const TICK = 3;                // секунд между обновлениями у хозяина
const MAX_LINES = 6;           // больше игроков в окно не выводим
const HOST_PROBE = 'HostProbe'; // свойство комнаты: что typeof показал у хозяина
const VER_COLUMN = 'VerSeen';   // свойство игрока: версия, которую прочитал хозяин

const hostProbe = Properties.GetContext().Get(HOST_PROBE);
let timerFiredHere = false; // OnTimer приходит только хозяину: так узнаём хозяина и на старом клиенте

function setIfChanged(prop, value) {
	if (prop.Value !== value) prop.Value = value;
}

// --- проверки: всё читается на этом устройстве ---

// Inventory.Hurt появился в 1.805 вместе с ClientVersion
function probeTypeof() {
	return typeof api.Inventory.GetContext().Hurt;
}

function readVersion(player) {
	const prop = player.Properties.ClientVersion;
	if (prop === undefined || prop === null) return 'нет свойства';
	return String(prop.Value);
}

function readMinVersion() {
	const v = Players.MinClientVersion;
	return v === undefined ? 'нет свойства' : String(v);
}

function isHostHere() {
	const v = api.Room.IsHost;
	return v === undefined ? timerFiredHere : v;
}

// --- отчёт на экране этого устройства ---

function verdict(here, atHost) {
	if (isHostHere()) return 'Вы хозяин. Вывод про typeof смотрите на экране другого игрока.';
	if (!atHost) return 'Данных от хозяина ещё нет. Смените команду через пару секунд.';
	if (here !== atHost) return 'ДОКАЗАНО: typeof видит API этого устройства, а не хозяина.';
	return 'Результаты совпали: это ничего не доказывает. Нужны клиенты до 1.805 и 1.805+.';
}

function buildReport() {
	const here = probeTypeof();
	const atHost = hostProbe.Value;
	const lines = [
		verdict(here, atHost),
		'Это устройство: ' + (isHostHere() ? 'хозяин' : 'обычный игрок'),
		'typeof Hurt здесь: ' + here,
		'typeof Hurt у хозяина: ' + (atHost || 'неизвестно'),
		'MinClientVersion: ' + readMinVersion(),
		'ClientVersion игроков:'
	];
	const all = Players.All;
	for (let i = 0; i < all.length && i < MAX_LINES; ++i) {
		lines.push(all[i].NickName + ': ' + readVersion(all[i]));
	}
	return lines.join('\n');
}

function showReport() {
	try {
		api.msg.Show(buildReport(), 'Проверка API');
	} catch (e) {
		api.msg.ShowError('Ошибка проверки: ' + e, 'Проверка API');
	}
}

// --- команды: выбор или смена команды показывает отчёт у всех ---

Teams.Add('Blue', 'Teams/Blue', new Color(0, 0, 1, 0));
Teams.Add('Red', 'Teams/Red', new Color(1, 0, 0, 0));
Teams.Get('Blue').Spawns.SpawnPointsGroups.Add(1);
Teams.Get('Red').Spawns.SpawnPointsGroups.Add(2);

Teams.OnRequestJoinTeam.Add(function (player, team) {
	if (team.IsActive) team.Add(player);
});
Teams.OnPlayerChangeTeam.Add(function (player) {
	if (!player.Team) return;
	player.Spawns.Spawn();
	showReport();
});

// --- запасной вывод: подсказка и таблица ---

api.LeaderBoard.PlayerLeaderBoardValues = [
	new DisplayValueHeader(VER_COLUMN, 'Версия', 'Версия')
];

function publish() {
	setIfChanged(hostProbe, probeTypeof());
	const all = Players.All;
	for (let i = 0; i < all.length; ++i) {
		setIfChanged(all[i].Properties.Get(VER_COLUMN), readVersion(all[i]));
	}
	setIfChanged(api.Ui.GetContext().Hint, 'Мин. версия: ' + readMinVersion() + '. Смените команду для отчёта');
}

const tick = api.Timers.GetContext().Get('Tick');
tick.OnTimer.Add(function () {
	timerFiredHere = true;
	publish();
});

// у обычного игрока эти записи молча игнорируются
publish();
tick.RestartLoop(TICK);
