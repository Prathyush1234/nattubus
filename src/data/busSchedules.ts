import { BusScheduleItem, RouteId, RouteInfo } from '../types/bus';

// Central local boarding hub around Ariyallur / Vallikkunnu / Kadalundi Nagaram corridor
export const HUB_COORDS = {
  lat: 11.1245,
  lng: 75.8532,
  labelMl: 'പ്രധാന സ്റ്റോപ്പ് (നാട്ടുബസ് ഹബ്)',
  labelEn: 'Main Boarding Stop',
};

export const ROUTES: RouteInfo[] = [
  {
    id: 'kottakkadavu',
    nameMl: 'കോട്ടക്കടവ്',
    nameEn: 'Kottakkadavu',
    shortMl: 'കോട്ടക്കടവ്',
    directionLabelMl: 'കോട്ടക്കടവ് ഭാഗത്തേക്ക്',
    avgDurationMin: 30,
    waypoints: [
      { lat: 11.1245, lng: 75.8532, labelMl: 'പ്രധാന സ്റ്റോപ്പ്', labelEn: 'Main Stop' },
      { lat: 11.1322, lng: 75.8448, labelMl: 'അരിയല്ലൂർ', labelEn: 'Ariyallur' },
      { lat: 11.1398, lng: 75.8391, labelMl: 'വള്ളിക്കുന്ന്', labelEn: 'Vallikkunnu' },
      { lat: 11.1476, lng: 75.8344, labelMl: 'കോട്ടക്കടവ്', labelEn: 'Kottakkadavu' },
    ],
  },
  {
    id: 'chemmad',
    nameMl: 'ചെമ്മാട്',
    nameEn: 'Chemmad',
    shortMl: 'ചെമ്മാട്',
    directionLabelMl: 'ചെമ്മാട് ഭാഗത്തേക്ക്',
    avgDurationMin: 35,
    waypoints: [
      { lat: 11.1245, lng: 75.8532, labelMl: 'പ്രധാന സ്റ്റോപ്പ്', labelEn: 'Main Stop' },
      { lat: 11.0942, lng: 75.8645, labelMl: 'പരപ്പനങ്ങാടി ജംഗ്ഷൻ', labelEn: 'Parappanangadi Jn' },
      { lat: 11.0695, lng: 75.8875, labelMl: 'തിരൂരങ്ങാടി', labelEn: 'Tirurangadi' },
      { lat: 11.0536, lng: 75.8998, labelMl: 'ചെമ്മാട്', labelEn: 'Chemmad' },
    ],
  },
  {
    id: 'university',
    nameMl: 'യൂണിവേഴ്സിറ്റി',
    nameEn: 'Calicut University',
    shortMl: 'യൂണിവേഴ്സിറ്റി',
    directionLabelMl: 'യൂണിവേഴ്സിറ്റി ഭാഗത്തേക്ക്',
    avgDurationMin: 25,
    waypoints: [
      { lat: 11.1245, lng: 75.8532, labelMl: 'പ്രധാന സ്റ്റോപ്പ്', labelEn: 'Main Stop' },
      { lat: 11.1292, lng: 75.8712, labelMl: 'ചേലേമ്പ്ര', labelEn: 'Chelembra' },
      { lat: 11.1341, lng: 75.8914, labelMl: 'തേഞ്ഞിപ്പലം / യൂണിവേഴ്സിറ്റി', labelEn: 'Calicut University' },
    ],
  },
  {
    id: 'feroke_mookkathukadavu',
    nameMl: 'ഫറോക്ക് (മൂക്കത്തുകടവ് വഴി)',
    nameEn: 'Feroke (via Mookkathukadavu)',
    shortMl: 'ഫറോക്ക് (മൂക്കത്തുകടവ്)',
    directionLabelMl: 'ഫറോക്ക് (മൂക്കത്തുകടവ് വഴി)',
    avgDurationMin: 35,
    waypoints: [
      { lat: 11.1245, lng: 75.8532, labelMl: 'പ്രധാന സ്റ്റോപ്പ്', labelEn: 'Main Stop' },
      { lat: 11.1482, lng: 75.8475, labelMl: 'മൂക്കത്തുകടവ്', labelEn: 'Mookkathukadavu' },
      { lat: 11.1645, lng: 75.8442, labelMl: 'ചുങ്കം', labelEn: 'Chungam' },
      { lat: 11.1782, lng: 75.8384, labelMl: 'ഫറോക്ക്', labelEn: 'Feroke' },
    ],
  },
  {
    id: 'feroke_ramanattukara',
    nameMl: 'ഫറോക്ക് (രാമനാട്ടുകര വഴി)',
    nameEn: 'Feroke (via Ramanattukara)',
    shortMl: 'ഫറോക്ക് (രാമനാട്ടുകര)',
    directionLabelMl: 'ഫറോക്ക് (രാമനാട്ടുകര വഴി)',
    avgDurationMin: 40,
    waypoints: [
      { lat: 11.1245, lng: 75.8532, labelMl: 'പ്രധാന സ്റ്റോപ്പ്', labelEn: 'Main Stop' },
      { lat: 11.1415, lng: 75.8758, labelMl: 'ഇടിമുഴിക്കൽ', labelEn: 'Idimuzhikal' },
      { lat: 11.1778, lng: 75.8698, labelMl: 'രാമനാട്ടുകര', labelEn: 'Ramanattukara' },
      { lat: 11.1782, lng: 75.8384, labelMl: 'ഫറോക്ക്', labelEn: 'Feroke' },
    ],
  },
  {
    id: 'athani',
    nameMl: 'അത്താണി',
    nameEn: 'Athani / Athanikkal',
    shortMl: 'അത്താണി',
    directionLabelMl: 'അത്താണി / അത്താണിക്കൽ ഭാഗത്തേക്ക്',
    avgDurationMin: 25,
    waypoints: [
      { lat: 11.1245, lng: 75.8532, labelMl: 'പ്രധാന സ്റ്റോപ്പ്', labelEn: 'Main Stop' },
      { lat: 11.1165, lng: 75.8452, labelMl: 'അത്താണിക്കൽ', labelEn: 'Athanikkal' },
      { lat: 11.1095, lng: 75.8398, labelMl: 'അത്താണി', labelEn: 'Athani' },
    ],
  },
  {
    id: 'kondotty_pallikkal',
    nameMl: 'കൊണ്ടോട്ടി (പള്ളിക്കൽ വഴി)',
    nameEn: 'Kondotty (via Pallikkal)',
    shortMl: 'കൊണ്ടോട്ടി',
    directionLabelMl: 'കൊണ്ടോട്ടി (പള്ളിക്കൽ വഴി)',
    avgDurationMin: 45,
    waypoints: [
      { lat: 11.1245, lng: 75.8532, labelMl: 'പ്രധാന സ്റ്റോപ്പ്', labelEn: 'Main Stop' },
      { lat: 11.1355, lng: 75.8942, labelMl: 'കാക്കഞ്ചേരി', labelEn: 'Kakkenchery' },
      { lat: 11.1422, lng: 75.9248, labelMl: 'പള്ളിക്കൽ ബസാർ', labelEn: 'Pallikkal' },
      { lat: 11.1456, lng: 75.9642, labelMl: 'കൊണ്ടോട്ടി', labelEn: 'Kondotty' },
    ],
  },
  {
    id: 'kozhikode',
    nameMl: 'കോഴിക്കോട്',
    nameEn: 'Kozhikode',
    shortMl: 'കോഴിക്കോട്',
    directionLabelMl: 'കോഴിക്കോട് ഭാഗത്തേക്ക്',
    avgDurationMin: 55,
    waypoints: [
      { lat: 11.1245, lng: 75.8532, labelMl: 'പ്രധാന സ്റ്റോപ്പ്', labelEn: 'Main Stop' },
      { lat: 11.1782, lng: 75.8384, labelMl: 'ഫറോക്ക്', labelEn: 'Feroke' },
      { lat: 11.2155, lng: 75.8058, labelMl: 'മീഞ്ചന്ത', labelEn: 'Meenchanda' },
      { lat: 11.2588, lng: 75.7804, labelMl: 'കോഴിക്കോട്', labelEn: 'Kozhikode' },
    ],
  },
  {
    id: 'parappanangadi',
    nameMl: 'പരപ്പനങ്ങാടി',
    nameEn: 'Parappanangadi',
    shortMl: 'പരപ്പനങ്ങാടി',
    directionLabelMl: 'പരപ്പനങ്ങാടി ഭാഗത്തേക്ക്',
    avgDurationMin: 25,
    waypoints: [
      { lat: 11.1245, lng: 75.8532, labelMl: 'പ്രധാന സ്റ്റോപ്പ്', labelEn: 'Main Stop' },
      { lat: 11.0942, lng: 75.8512, labelMl: 'ആനങ്ങാടി', labelEn: 'Anangadi' },
      { lat: 11.0561, lng: 75.8538, labelMl: 'പരപ്പനങ്ങാടി', labelEn: 'Parappanangadi' },
    ],
  },
  {
    id: 'kadalundi',
    nameMl: 'കടലുണ്ടി',
    nameEn: 'Kadalundi',
    shortMl: 'കടലുണ്ടി',
    directionLabelMl: 'കടലുണ്ടി ഭാഗത്തേക്ക്',
    avgDurationMin: 25,
    waypoints: [
      { lat: 11.1245, lng: 75.8532, labelMl: 'പ്രധാന സ്റ്റോപ്പ്', labelEn: 'Main Stop' },
      { lat: 11.1328, lng: 75.8355, labelMl: 'ചാലിയം റോഡ്', labelEn: 'Chaliyam Rd' },
      { lat: 11.1282, lng: 75.8261, labelMl: 'കടലുണ്ടി', labelEn: 'Kadalundi' },
    ],
  },
];

export const ROUTE_MAP: Record<RouteId, RouteInfo> = ROUTES.reduce(
  (acc, r) => {
    acc[r.id] = r;
    return acc;
  },
  {} as Record<RouteId, RouteInfo>
);

const BUS_NAME_ALIASES: Record<string, string> = {
  'SMART': 'SMART Smart',
  'പെരിയമ്പലം': 'Periyambalam',
  'കോണ്ടസ': 'Contessa Kondassa',
  'തയ്യിൽ': 'Thayyil',
  'നിഷിയ': 'Nishiya Nisiya',
  'ബിസ്മില്ല': 'Bismilla Bismillah',
  'മിന്നൂട്ടി': 'Minnutti Minnootti',
  'മയിൽപീലി': 'Mayilpeeli',
  'ബിൻസാഗർ': 'Binsagar Bin Sagar',
  'ദായ്മോൻ': 'Daimon Daymon',
  'സർഫാസ്': 'Sarfas Sarfaz',
  'മയിൽ': 'Mayil',
  'ബസ് (പേര് നൽകിയിട്ടില്ല)': 'Unnamed Bus Local',
  'ഉർവ്വ': 'Urvva Urva',
  'ബസ് (കൈപ്പടയിൽ ചേർത്തത്)': 'Handwritten Bus Local',
  'ദായ്': 'Dayi Dai',
  'നിർമാല്യം': 'Nirmalyam',
  'ചാലിയം': 'Chaliyam',
};

export function parseTimeToMinutes(timeStr: string): number {
  const cleaned = timeStr.trim().toUpperCase();
  const match = cleaned.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/);
  if (!match) return 0;
  let hours = parseInt(match[1], 10);
  const mins = parseInt(match[2], 10);
  const period = match[3];
  if (period === 'PM' && hours !== 12) hours += 12;
  if (period === 'AM' && hours === 12) hours = 0;
  return hours * 60 + mins;
}

function entry(
  id: string,
  routeId: RouteId,
  busName: string,
  timeStr: string,
  note?: string
): BusScheduleItem {
  return {
    id,
    routeId,
    busName,
    busNameEn: BUS_NAME_ALIASES[busName] ?? busName,
    timeStr,
    minutesFromMidnight: parseTimeToMinutes(timeStr),
    note,
  };
}

export const INITIAL_BUS_SCHEDULES: BusScheduleItem[] = [
  // 1. കോട്ടക്കടവ് ഭാഗത്തേക്ക് (31 buses)
  entry('kot-1', 'kottakkadavu', 'SMART', '6:45 AM'),
  entry('kot-2', 'kottakkadavu', 'പെരിയമ്പലം', '7:55 AM'),
  entry('kot-3', 'kottakkadavu', 'കോണ്ടസ', '8:10 AM'),
  entry('kot-4', 'kottakkadavu', 'തയ്യിൽ', '8:30 AM'),
  entry('kot-5', 'kottakkadavu', 'നിഷിയ', '8:55 AM'),
  entry('kot-6', 'kottakkadavu', 'SMART', '9:15 AM'),
  entry('kot-7', 'kottakkadavu', 'ബിസ്മില്ല', '9:40 AM'),
  entry('kot-8', 'kottakkadavu', 'കോണ്ടസ', '9:50 AM'),
  entry('kot-9', 'kottakkadavu', 'പെരിയമ്പലം', '10:05 AM'),
  entry('kot-10', 'kottakkadavu', 'SMART', '10:15 AM'),
  entry('kot-11', 'kottakkadavu', 'കോണ്ടസ', '10:45 AM'),
  entry('kot-12', 'kottakkadavu', 'നിഷിയ', '11:05 AM'),
  entry('kot-13', 'kottakkadavu', 'തയ്യിൽ', '11:10 AM'),
  entry('kot-14', 'kottakkadavu', 'ബിസ്മില്ല', '11:35 AM', 'Board: 11:50 AM'),
  entry('kot-15', 'kottakkadavu', 'കോണ്ടസ', '11:55 AM'),
  entry('kot-16', 'kottakkadavu', 'പെരിയമ്പലം', '12:40 PM'),
  entry('kot-17', 'kottakkadavu', 'നിഷിയ', '1:15 PM'),
  entry('kot-18', 'kottakkadavu', 'തയ്യിൽ', '1:45 PM'),
  entry('kot-19', 'kottakkadavu', 'കോണ്ടസ', '1:50 PM'),
  entry('kot-20', 'kottakkadavu', 'SMART', '2:00 PM'),
  entry('kot-21', 'kottakkadavu', 'നിഷിയ', '2:25 PM'),
  entry('kot-22', 'kottakkadavu', 'ബിസ്മില്ല', '2:40 PM'),
  entry('kot-23', 'kottakkadavu', 'പെരിയമ്പലം', '2:50 PM'),
  entry('kot-24', 'kottakkadavu', 'കോണ്ടസ', '3:45 PM'),
  entry('kot-25', 'kottakkadavu', 'നിഷിയ', '3:55 PM'),
  entry('kot-26', 'kottakkadavu', 'SMART', '4:20 PM'),
  entry('kot-27', 'kottakkadavu', 'കോണ്ടസ', '4:35 PM'),
  entry('kot-28', 'kottakkadavu', 'തയ്യിൽ', '4:45 PM'),
  entry('kot-29', 'kottakkadavu', 'നിഷിയ', '5:30 PM'),
  entry('kot-30', 'kottakkadavu', 'പെരിയമ്പലം', '6:00 PM'),
  entry('kot-31', 'kottakkadavu', 'SMART', '6:05 PM'),

  // 2. ചെമ്മാട് ഭാഗത്തേക്ക് (17 buses)
  entry('che-1', 'chemmad', 'SMART', '7:00 AM'),
  entry('che-2', 'chemmad', 'നിഷിയ', '7:20 AM'),
  entry('che-3', 'chemmad', 'മിന്നൂട്ടി', '8:10 AM'),
  entry('che-4', 'chemmad', 'കോണ്ടസ', '8:15 AM', 'Handwritten note: 9:30 AM'),
  entry('che-5', 'chemmad', 'SMART', '9:40 AM'),
  entry('che-6', 'chemmad', 'കോണ്ടസ', '10:20 AM'),
  entry('che-7', 'chemmad', 'ബിസ്മില്ല', '10:35 AM'),
  entry('che-8', 'chemmad', 'കോണ്ടസ', '12:20 PM'),
  entry('che-9', 'chemmad', 'SMART', '12:30 PM'),
  entry('che-10', 'chemmad', 'ബിസ്മില്ല', '12:40 PM'),
  entry('che-11', 'chemmad', 'നിഷിയ', '1:40 PM'),
  entry('che-12', 'chemmad', 'കോണ്ടസ', '2:45 PM'),
  entry('che-13', 'chemmad', 'ബിസ്മില്ല', '3:20 PM'),
  entry('che-14', 'chemmad', 'SMART', '4:20 PM'),
  entry('che-15', 'chemmad', 'കോണ്ടസ', '5:15 PM'),
  entry('che-16', 'chemmad', 'ബിസ്മില്ല', '5:45 PM'),
  entry('che-17', 'chemmad', 'നിഷിയ', '6:10 PM'),

  // 3. യൂണിവേഴ്സിറ്റി ഭാഗത്തേക്ക് (14 buses)
  entry('uni-1', 'university', 'SMART', '7:15 AM'),
  entry('uni-2', 'university', 'മയിൽപീലി', '7:40 AM'),
  entry('uni-3', 'university', 'ബിൻസാഗർ', '7:50 AM'),
  entry('uni-4', 'university', 'ബിൻസാഗർ', '10:30 AM'),
  entry('uni-5', 'university', 'മയിൽപീലി', '11:30 AM'),
  entry('uni-6', 'university', 'നിഷിയ', '12:05 PM'),
  entry('uni-7', 'university', 'ബിൻസാഗർ', '12:50 PM'),
  entry('uni-8', 'university', 'മയിൽപീലി', '2:10 PM'),
  entry('uni-9', 'university', 'നിഷിയ', '3:00 PM'),
  entry('uni-10', 'university', 'SMART', '3:30 PM'),
  entry('uni-11', 'university', 'ബിൻസാഗർ', '4:15 PM'),
  entry('uni-12', 'university', 'നിഷിയ', '4:50 PM'),
  entry('uni-13', 'university', 'ബിൻസാഗർ', '5:55 PM'),
  entry('uni-14', 'university', 'നിഷിയ', '6:50 PM'),

  // 4. ഫറോക്ക് (മൂക്കത്തുകടവ് വഴി) (10 buses)
  entry('fm-1', 'feroke_mookkathukadavu', 'ബിൻസാഗർ', '7:00 AM'),
  entry('fm-2', 'feroke_mookkathukadavu', 'മയിൽപീലി', '8:15 AM'),
  entry('fm-3', 'feroke_mookkathukadavu', 'ബിൻസാഗർ', '9:40 AM'),
  entry('fm-4', 'feroke_mookkathukadavu', 'മയിൽപീലി', '10:30 AM'),
  entry('fm-5', 'feroke_mookkathukadavu', 'ബിൻസാഗർ', '11:45 AM'),
  entry('fm-6', 'feroke_mookkathukadavu', 'മയിൽപീലി', '12:20 PM'),
  entry('fm-7', 'feroke_mookkathukadavu', 'ബിൻസാഗർ', '3:00 PM'),
  entry('fm-8', 'feroke_mookkathukadavu', 'മയിൽപീലി', '3:30 PM'),
  entry('fm-9', 'feroke_mookkathukadavu', 'ബിൻസാഗർ', '5:00 PM', 'Handwritten note: 5:40 PM'),
  entry('fm-10', 'feroke_mookkathukadavu', 'ബിൻസാഗർ', '6:20 PM'),

  // 5. അത്താണി / അത്താണിക്കൽ ഭാഗത്തേക്ക് (8 buses)
  entry('ath-1', 'athani', 'ദായ്മോൻ', '6:55 AM'),
  entry('ath-2', 'athani', 'സർഫാസ്', '7:10 AM'),
  entry('ath-3', 'athani', 'ബിസ്മില്ല', '7:30 AM'),
  entry('ath-4', 'athani', 'കോണ്ടസ', '7:40 AM'),
  entry('ath-5', 'athani', 'ദായ്മോൻ', '9:30 AM'),
  entry('ath-6', 'athani', 'ദായ്മോൻ', '1:30 PM'),
  entry('ath-7', 'athani', 'മയിൽ', '7:15 PM'),
  entry('ath-8', 'athani', 'SMART', '7:40 PM'),

  // 6. കൊണ്ടോട്ടി (പള്ളിക്കൽ വഴി) (9 buses)
  entry('kon-1', 'kondotty_pallikkal', 'ബസ് (പേര് നൽകിയിട്ടില്ല)', '7:30 AM'),
  entry('kon-2', 'kondotty_pallikkal', 'പെരിയമ്പലം', '8:25 AM'),
  entry('kon-3', 'kondotty_pallikkal', 'കോണ്ടസ', '8:35 AM'),
  entry('kon-4', 'kondotty_pallikkal', 'ഉർവ്വ', '11:00 AM'),
  entry('kon-5', 'kondotty_pallikkal', 'കോണ്ടസ', '11:30 AM'),
  entry('kon-6', 'kondotty_pallikkal', 'ബസ് (കൈപ്പടയിൽ ചേർത്തത്)', '1:15 PM'),
  entry('kon-7', 'kondotty_pallikkal', 'പെരിയമ്പലം', '3:50 PM'),
  entry('kon-8', 'kondotty_pallikkal', 'കോണ്ടസ', '4:10 PM'),
  entry('kon-9', 'kondotty_pallikkal', 'പെരിയമ്പലം', '6:15 PM'),

  // 7. ഫറോക്ക് (രാമനാട്ടുകര വഴി) (5 buses)
  entry('fr-1', 'feroke_ramanattukara', 'ബസ് (പേര് നൽകിയിട്ടില്ല)', '6:45 AM'),
  entry('fr-2', 'feroke_ramanattukara', 'മയിൽ', '8:55 AM'),
  entry('fr-3', 'feroke_ramanattukara', 'മയിൽ', '11:40 AM'),
  entry('fr-4', 'feroke_ramanattukara', 'മയിൽ', '2:20 PM'),
  entry('fr-5', 'feroke_ramanattukara', 'ബസ് (കൈപ്പടയിൽ ചേർത്തത്)', '5:20 PM'),

  // 8. കോഴിക്കോട് ഭാഗത്തേക്ക് (3 buses)
  entry('koz-1', 'kozhikode', 'ദായ്', '7:10 AM'),
  entry('koz-2', 'kozhikode', 'ദായ്', '9:50 AM'),
  entry('koz-3', 'kozhikode', 'ദായ്', '1:45 PM'),

  // 9. പരപ്പനങ്ങാടി ഭാഗത്തേക്ക് (3 buses)
  entry('par-1', 'parappanangadi', 'SMART', '6:30 AM'),
  entry('par-2', 'parappanangadi', 'SMART', '4:55 PM'),
  entry('par-3', 'parappanangadi', 'നിർമാല്യം', '5:15 PM'),

  // 10. കടലുണ്ടി ഭാഗത്തേക്ക് (2 buses)
  entry('kad-1', 'kadalundi', 'SMART', '11:35 AM'),
  entry('kad-2', 'kadalundi', 'ചാലിയം', '3:00 PM'),
];
