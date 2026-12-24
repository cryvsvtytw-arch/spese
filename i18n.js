// Testi e formati di ogni lingua. Le tre voci hanno le stesse chiavi: lo verifica un test.
const APP = '$pe$e';

const it = {
  name: 'Italiano',
  locale: 'it-IT',
  icons: {
    'shopping-basket': 'Cestino della spesa', 'house': 'Casa', 'bus': 'Autobus', 'utensils': 'Posate', 'heart-pulse': 'Cuore', 'clapperboard': 'Ciak', 'shapes': 'Forme', 'banknote': 'Banconota', 'gift': 'Regalo', 'undo-2': 'Freccia indietro', 'tag': 'Etichetta', 'car': 'Auto', 'fuel': 'Carburante', 'coffee': 'Caffè', 'shirt': 'Maglietta', 'smartphone': 'Telefono', 'lightbulb': 'Lampadina', 'receipt': 'Scontrino', 'wrench': 'Chiave inglese', 'baby': 'Bimbo', 'paw-print': 'Zampa', 'graduation-cap': 'Tocco da laurea', 'book-open': 'Libro', 'dumbbell': 'Manubrio', 'plane': 'Aereo', 'palette': 'Tavolozza', 'piggy-bank': 'Salvadanaio',
  },
  decimal: ',',
  defaults: {
    out: ['Spesa', 'Casa', 'Trasporti', 'Ristoranti', 'Salute', 'Svago', 'Altro'],
    in: ['Stipendio', 'Regali', 'Rimborsi', 'Altro'],
  },
  sections: 'Sezioni', add: 'Aggiungi', month: 'Mese', overview: 'Andamento', settings: 'Impostazioni',

  editEntry: 'Modifica voce', editRule: 'Voce ricorrente',
  type: 'Tipo', expense: 'Spesa', income: 'Entrata', amount: 'Importo', category: 'Categoria',
  date: 'Data', nextDate: 'Prossima data', note: 'Nota (facoltativa)', repeat: 'Ripeti ogni mese', shared: 'In comune',
  yourShare: (amount) => `La tua parte: ${amount}`,
  shareHint: 'Scrivi il totale: conta solo la tua metà.',
  sharedTotal: (amount) => `In comune, totale ${amount}`,
  save: 'Salva', saveChanges: 'Salva modifiche', cancel: 'Annulla', deleteEntry: 'Elimina voce', stopRule: 'Interrompi',
  badAmount: 'Scrivi un importo maggiore di zero, per esempio 12,50.',
  noCategory: 'Scegli una categoria.', badDate: 'Scegli una data valida.', pastDate: 'La prossima data deve essere futura.',
  saved: (out, amount, shared, cat) => `${out ? 'Spesa' : 'Entrata'} salvata: ${amount}${shared ? ' (la tua parte)' : ''}, ${cat}.`,
  changed: 'Modifica salvata.',
  send: 'Invia', sendShared: "Invia all'altro telefono", paste: 'Incolla spesa', pasteLabel: 'Incolla qui il messaggio ricevuto',
  message: (amount, share, note, date, code) => `Spesa in comune: ${amount}${note && ` (${note})`}, ${date}. La tua parte è ${share}.\n\nCopia tutto questo messaggio, poi in ${APP} apri "Aggiungi" e tocca "Incolla spesa".\n\n${code}`,
  copied: 'Messaggio copiato: incollalo in una chat.', notCopied: 'Non riesco a copiare il messaggio.',
  received: 'Spesa ricevuta: controlla e tocca Salva.', alreadyHere: "Questa spesa c'è già.", noShared: 'Nel testo non trovo una spesa: copia il messaggio intero.',
  overBy: (amount) => `Limite superato di ${amount}.`,
  confirmDelete: 'Eliminare questa voce?', confirmStop: 'Interrompere questa voce ricorrente? Le voci già create restano.',
  deleted: 'Voce eliminata.', stopped: 'Voce ricorrente interrotta.',

  previousMonth: 'Mese precedente', nextMonth: 'Mese successivo',
  balance: 'Saldo del mese', totalIn: 'Entrate', totalOut: 'Uscite', byCategory: 'Uscite per categoria', entries: 'Movimenti', noEntries: 'Nessuna voce in questo mese.',
  comparison(amount, more, month, days) {
    const a = /^a/.test(month) ? 'ad' : 'a';
    if (!amount) return `Hai speso quanto ${!days ? `${a} ${month}` : days === 1 ? `nel primo giorno di ${month}` : `nei primi ${days} giorni di ${month}`}.`;
    return `Hai speso ${amount} ${more ? 'in più' : 'in meno'} rispetto ${!days ? `${a} ${month}` : days === 1 ? `al primo giorno di ${month}` : `ai primi ${days} giorni di ${month}`}.`;
  },
  usedIncome: (percent) => `Hai speso il ${percent}% delle entrate`,
  limitOver: (limit, over) => `Limite di ${limit} superato di ${over}`,
  limitLeft: (limit, left) => `Limite ${limit}, restano ${left}`,

  period: 'Periodo', lastMonths: (n) => `${n} mesi`,
  averageLeft: 'In media ti restano al mese', averageShort: 'In media ti mancano al mese', averageNote: 'Media dei mesi completi, senza quello in corso',
  noAverage: 'La media arriva alla fine del primo mese',
  inOut: 'Entrate e uscite', monthBalance: 'Saldo', openMonth: 'Apri il mese',
  savedTitle: 'Quanto hai messo da parte', savedSince: (month) => `Somma dei saldi da ${month}`,
  whereTitle: 'Dove vanno i soldi', noTrend: 'Aggiungi la prima voce: qui vedrai come cambiano entrate e uscite.',

  yourData: 'I tuoi dati', dataHint: 'Restano solo su questo telefono. Se lo perdi, li recuperi soltanto da un backup.',
  lastBackup: (date) => `Ultimo backup: ${date}`, neverBackedUp: 'Nessun backup finora',
  backup: 'Fai un backup', restore: 'Ripristina un backup', exportCsv: 'Esporta per Excel',
  dueLast: (date) => `L'ultimo backup è del ${date}.`, dueNever: 'Non hai ancora fatto un backup.', backupNow: 'Fai un backup ora',
  backedUp: 'Backup creato.', restored: 'Backup ripristinato.',
  badBackup: `Il file non è un backup valido di ${APP}.`, unchanged: 'I tuoi dati non sono cambiati.',
  confirmRestore: (n, now) => `Ripristinare il backup con ${n === 1 ? '1 voce' : `${n} voci`}? ${now === null ? 'I dati illeggibili verranno sostituiti.'
    : now === 1 ? "Ora c'è 1 voce: verrà sostituita." : `Ora ci sono ${now} voci: verranno sostituite.`}`,
  language: 'Lingua',
  recurring: 'Voci ricorrenti', recurringHint: 'Per crearne una, attiva "Ripeti ogni mese" quando aggiungi una voce.',
  nextOn: (note, date) => `${note ? `${note}, p` : 'P'}rossima il ${date}`,
  expenseCategories: 'Categorie di spesa', incomeCategories: 'Categorie di entrata',
  nameHead: 'Nome', limitHead: 'Limite al mese', noLimit: 'nessuno', newCategory: 'Nuova categoria',
  categoryName: (name) => `Nome della categoria ${name}`, categoryLimit: (name) => `Limite mensile per ${name}`, deleteCategory: (name) => `Elimina ${name}`, categoryIcon: (name) => `Icona di ${name}`,
  confirmCategory: (name, other) => `Eliminare "${name}"? Le sue voci passano a "${other}".`,
  categoryAdded: 'Categoria aggiunta.', categoryDeleted: 'Categoria eliminata.',
  emptyName: 'Scrivi un nome per la categoria.', longName: (max) => `Il nome può avere al massimo ${max} caratteri.`, nameTaken: (name) => `"${name}" esiste già.`,
  badLimit: 'Limite non valido: scrivi un importo come 200 o 200,50.',
  csv: ['Data', 'Tipo', 'Categoria', 'Importo', 'Nota', 'Totale in comune'],

  notSaved: 'Modifica non salvata: la memoria del telefono è piena o bloccata.',
  installTitle: `Metti ${APP} nella schermata Home`,
  installSteps: [
    'Tocca Condividi. In Safari può trovarsi nel menu con i tre puntini.',
    'Scegli "Aggiungi alla schermata Home". Se vedi l\'opzione per aprirla come app web, lasciala attiva.',
    `Apri ${APP} dalla nuova icona.`,
  ],
  installPrivacy: 'I dati restano sul tuo telefono: nessun account, esce solo ciò che decidi di inviare tu.',
  brokenTitle: 'Non riesco a leggere i dati salvati',
  brokenText: 'Non ho modificato nulla. Salva una copia dei dati così come sono, poi ripristina il tuo ultimo backup.',
  saveCopy: 'Salva una copia', storageBlocked: 'La memoria del browser è bloccata.',
};

const en = {
  name: 'English',
  locale: 'en-GB',
  icons: {
    'shopping-basket': 'Basket', 'house': 'House', 'bus': 'Bus', 'utensils': 'Cutlery', 'heart-pulse': 'Heart', 'clapperboard': 'Clapperboard', 'shapes': 'Shapes', 'banknote': 'Banknote', 'gift': 'Gift', 'undo-2': 'Back arrow', 'tag': 'Tag', 'car': 'Car', 'fuel': 'Fuel', 'coffee': 'Coffee', 'shirt': 'T-shirt', 'smartphone': 'Phone', 'lightbulb': 'Light bulb', 'receipt': 'Receipt', 'wrench': 'Wrench', 'baby': 'Baby', 'paw-print': 'Paw', 'graduation-cap': 'Graduation cap', 'book-open': 'Book', 'dumbbell': 'Dumbbell', 'plane': 'Plane', 'palette': 'Palette', 'piggy-bank': 'Piggy bank',
  },
  decimal: '.',
  defaults: {
    out: ['Groceries', 'Home', 'Transport', 'Restaurants', 'Health', 'Leisure', 'Other'],
    in: ['Salary', 'Gifts', 'Refunds', 'Other'],
  },
  sections: 'Sections', add: 'Add', month: 'Month', overview: 'Trends', settings: 'Settings',

  editEntry: 'Edit entry', editRule: 'Recurring entry',
  type: 'Type', expense: 'Expense', income: 'Income', amount: 'Amount', category: 'Category',
  date: 'Date', nextDate: 'Next date', note: 'Note (optional)', repeat: 'Repeat every month', shared: 'Shared',
  yourShare: (amount) => `Your share: ${amount}`,
  shareHint: 'Enter the full amount: only your half counts.',
  sharedTotal: (amount) => `Shared, total ${amount}`,
  save: 'Save', saveChanges: 'Save changes', cancel: 'Cancel', deleteEntry: 'Delete entry', stopRule: 'Stop repeating',
  badAmount: 'Enter an amount above zero, for example 12.50.',
  noCategory: 'Choose a category.', badDate: 'Choose a valid date.', pastDate: 'The next date must be in the future.',
  saved: (out, amount, shared, cat) => `${out ? 'Expense' : 'Income'} saved: ${amount}${shared ? ' (your share)' : ''}, ${cat}.`,
  changed: 'Changes saved.',
  send: 'Send', sendShared: 'Send to the other phone', paste: 'Paste expense', pasteLabel: 'Paste the message you received here',
  message: (amount, share, note, date, code) => `Shared expense: ${amount}${note && ` (${note})`}, ${date}. Your share is ${share}.\n\nCopy this whole message, then in ${APP} open "Add" and tap "Paste expense".\n\n${code}`,
  copied: 'Message copied: paste it into a chat.', notCopied: 'The message could not be copied.',
  received: 'Expense received: check it and tap Save.', alreadyHere: 'You already have this expense.', noShared: 'No expense found in the text: copy the whole message.',
  overBy: (amount) => `Over the limit by ${amount}.`,
  confirmDelete: 'Delete this entry?', confirmStop: 'Stop this recurring entry? Entries already created will stay.',
  deleted: 'Entry deleted.', stopped: 'Recurring entry stopped.',

  previousMonth: 'Previous month', nextMonth: 'Next month',
  balance: 'Balance this month', totalIn: 'Income', totalOut: 'Expenses', byCategory: 'Expenses by category', entries: 'Entries', noEntries: 'No entries this month.',
  comparison(amount, more, month, days) {
    const when = !days ? `in ${month}` : days === 1 ? `on the first day of ${month}` : `in the first ${days} days of ${month}`;
    return amount ? `You spent ${amount} ${more ? 'more' : 'less'} than ${when}.` : `You spent as much as ${when}.`;
  },
  usedIncome: (percent) => `You spent ${percent}% of your income`,
  limitOver: (limit, over) => `Over the ${limit} limit by ${over}`,
  limitLeft: (limit, left) => `Limit ${limit}, ${left} left`,

  period: 'Period', lastMonths: (n) => `${n} months`,
  averageLeft: 'Left over per month, on average', averageShort: 'Short per month, on average', averageNote: 'Average of full months, without the current one',
  noAverage: 'The average appears after your first full month',
  inOut: 'Income and expenses', monthBalance: 'Balance', openMonth: 'Open month',
  savedTitle: 'How much you put aside', savedSince: (month) => `Sum of the balances since ${month}`,
  whereTitle: 'Where the money goes', noTrend: 'Add your first entry: here you will see how income and expenses change.',

  yourData: 'Your data', dataHint: 'It stays on this phone only. If you lose the phone, a backup is the only way to get it back.',
  lastBackup: (date) => `Last backup: ${date}`, neverBackedUp: 'No backup yet',
  backup: 'Back up', restore: 'Restore a backup', exportCsv: 'Export for Excel',
  dueLast: (date) => `Your last backup was on ${date}.`, dueNever: 'You have not made a backup yet.', backupNow: 'Back up now',
  backedUp: 'Backup created.', restored: 'Backup restored.',
  badBackup: `This file is not a valid ${APP} backup.`, unchanged: 'Your data has not changed.',
  confirmRestore: (n, now) => `Restore the backup with ${n === 1 ? '1 entry' : `${n} entries`}? ${now === null ? 'The unreadable data will be replaced.'
    : now === 1 ? 'The 1 entry you have now will be replaced.' : `The ${now} entries you have now will be replaced.`}`,
  language: 'Language',
  recurring: 'Recurring entries', recurringHint: 'To create one, turn on "Repeat every month" when you add an entry.',
  nextOn: (note, date) => `${note ? `${note}, n` : 'N'}ext on ${date}`,
  expenseCategories: 'Expense categories', incomeCategories: 'Income categories',
  nameHead: 'Name', limitHead: 'Monthly limit', noLimit: 'none', newCategory: 'New category',
  categoryName: (name) => `Name of the ${name} category`, categoryLimit: (name) => `Monthly limit for ${name}`, deleteCategory: (name) => `Delete ${name}`, categoryIcon: (name) => `Icon for ${name}`,
  confirmCategory: (name, other) => `Delete "${name}"? Its entries will move to "${other}".`,
  categoryAdded: 'Category added.', categoryDeleted: 'Category deleted.',
  emptyName: 'Enter a name for the category.', longName: (max) => `The name can have at most ${max} characters.`, nameTaken: (name) => `"${name}" already exists.`,
  badLimit: 'Invalid limit: enter an amount such as 200 or 200.50.',
  csv: ['Date', 'Type', 'Category', 'Amount', 'Note', 'Shared total'],

  notSaved: 'Change not saved: the phone storage is full or blocked.',
  installTitle: `Add ${APP} to the Home Screen`,
  installSteps: [
    'Tap Share. In Safari it may be in the three-dot menu.',
    'Choose "Add to Home Screen". If you see an option to open it as a web app, leave it on.',
    `Open ${APP} from the new icon.`,
  ],
  installPrivacy: 'Your data stays on your phone: no account, and only what you choose to send leaves it.',
  brokenTitle: 'The saved data cannot be read',
  brokenText: 'Nothing has been changed. Save a copy of the data as it is, then restore your last backup.',
  saveCopy: 'Save a copy', storageBlocked: 'The browser storage is blocked.',
};

const es = {
  name: 'Español',
  locale: 'es-ES',
  icons: {
    'shopping-basket': 'Cesta', 'house': 'Casa', 'bus': 'Autobús', 'utensils': 'Cubiertos', 'heart-pulse': 'Corazón', 'clapperboard': 'Claqueta', 'shapes': 'Formas', 'banknote': 'Billete', 'gift': 'Regalo', 'undo-2': 'Flecha atrás', 'tag': 'Etiqueta', 'car': 'Coche', 'fuel': 'Combustible', 'coffee': 'Café', 'shirt': 'Camiseta', 'smartphone': 'Teléfono', 'lightbulb': 'Bombilla', 'receipt': 'Recibo', 'wrench': 'Llave inglesa', 'baby': 'Bebé', 'paw-print': 'Huella', 'graduation-cap': 'Birrete', 'book-open': 'Libro', 'dumbbell': 'Mancuerna', 'plane': 'Avión', 'palette': 'Paleta', 'piggy-bank': 'Hucha',
  },
  decimal: ',',
  defaults: {
    out: ['Compra', 'Casa', 'Transporte', 'Restaurantes', 'Salud', 'Ocio', 'Otros'],
    in: ['Nómina', 'Regalos', 'Reembolsos', 'Otros'],
  },
  sections: 'Secciones', add: 'Añadir', month: 'Mes', overview: 'Evolución', settings: 'Ajustes',

  editEntry: 'Editar movimiento', editRule: 'Movimiento periódico',
  type: 'Tipo', expense: 'Gasto', income: 'Ingreso', amount: 'Importe', category: 'Categoría',
  date: 'Fecha', nextDate: 'Próxima fecha', note: 'Nota (opcional)', repeat: 'Repetir cada mes', shared: 'Compartido',
  yourShare: (amount) => `Tu parte: ${amount}`,
  shareHint: 'Escribe el total: solo cuenta tu mitad.',
  sharedTotal: (amount) => `Compartido, total ${amount}`,
  save: 'Guardar', saveChanges: 'Guardar cambios', cancel: 'Cancelar', deleteEntry: 'Eliminar movimiento', stopRule: 'Dejar de repetir',
  badAmount: 'Escribe un importe mayor que cero, por ejemplo 12,50.',
  noCategory: 'Elige una categoría.', badDate: 'Elige una fecha válida.', pastDate: 'La próxima fecha debe ser futura.',
  saved: (out, amount, shared, cat) => `${out ? 'Gasto' : 'Ingreso'} guardado: ${amount}${shared ? ' (tu parte)' : ''}, ${cat}.`,
  changed: 'Cambios guardados.',
  send: 'Enviar', sendShared: 'Enviar al otro teléfono', paste: 'Pegar gasto', pasteLabel: 'Pega aquí el mensaje recibido',
  message: (amount, share, note, date, code) => `Gasto compartido: ${amount}${note && ` (${note})`}, ${date}. Tu parte es ${share}.\n\nCopia todo este mensaje y luego, en ${APP}, abre "Añadir" y toca "Pegar gasto".\n\n${code}`,
  copied: 'Mensaje copiado: pégalo en un chat.', notCopied: 'No se puede copiar el mensaje.',
  received: 'Gasto recibido: revísalo y toca Guardar.', alreadyHere: 'Este gasto ya está.', noShared: 'No encuentro ningún gasto en el texto: copia el mensaje entero.',
  overBy: (amount) => `Límite superado en ${amount}.`,
  confirmDelete: '¿Eliminar este movimiento?', confirmStop: '¿Dejar de repetir este movimiento? Los que ya se han creado se conservan.',
  deleted: 'Movimiento eliminado.', stopped: 'El movimiento ya no se repite.',

  previousMonth: 'Mes anterior', nextMonth: 'Mes siguiente',
  balance: 'Saldo del mes', totalIn: 'Ingresos', totalOut: 'Gastos', byCategory: 'Gastos por categoría', entries: 'Movimientos', noEntries: 'No hay movimientos este mes.',
  comparison(amount, more, month, days) {
    const when = !days ? `en ${month}` : days === 1 ? `el primer día de ${month}` : `en los primeros ${days} días de ${month}`;
    return amount ? `Has gastado ${amount} ${more ? 'más' : 'menos'} que ${when}.` : `Has gastado lo mismo que ${when}.`;
  },
  usedIncome: (percent) => `Has gastado el ${percent}% de tus ingresos`,
  limitOver: (limit, over) => `Límite de ${limit} superado en ${over}`,
  limitLeft: (limit, left) => `Límite ${limit}, quedan ${left}`,

  period: 'Periodo', lastMonths: (n) => `${n} meses`,
  averageLeft: 'De media te quedan al mes', averageShort: 'De media te faltan al mes', averageNote: 'Media de los meses completos, sin el actual',
  noAverage: 'La media aparece al terminar el primer mes',
  inOut: 'Ingresos y gastos', monthBalance: 'Saldo', openMonth: 'Abrir el mes',
  savedTitle: 'Cuánto has ahorrado', savedSince: (month) => `Suma de los saldos desde ${month}`,
  whereTitle: 'En qué se va el dinero', noTrend: 'Añade el primer movimiento: aquí verás cómo cambian ingresos y gastos.',

  yourData: 'Tus datos', dataHint: 'Se quedan solo en este teléfono. Si lo pierdes, solo podrás recuperarlos con una copia de seguridad.',
  lastBackup: (date) => `Última copia: ${date}`, neverBackedUp: 'Aún no hay ninguna copia',
  backup: 'Hacer una copia de seguridad', restore: 'Restaurar una copia', exportCsv: 'Exportar para Excel',
  dueLast: (date) => `Tu última copia de seguridad es del ${date}.`, dueNever: 'Aún no has hecho una copia de seguridad.', backupNow: 'Hacer una copia ahora',
  backedUp: 'Copia creada.', restored: 'Copia restaurada.',
  badBackup: `El archivo no es una copia válida de ${APP}.`, unchanged: 'Tus datos no han cambiado.',
  confirmRestore: (n, now) => `¿Restaurar la copia con ${n === 1 ? '1 movimiento' : `${n} movimientos`}? ${now === null ? 'Se sustituirán los datos ilegibles.'
    : now === 1 ? 'Se sustituirá el único movimiento que tienes ahora.' : `Se sustituirán los ${now} movimientos que tienes ahora.`}`,
  language: 'Idioma',
  recurring: 'Movimientos periódicos', recurringHint: 'Para crear uno, activa "Repetir cada mes" al añadir un movimiento.',
  nextOn: (note, date) => `${note ? `${note}, p` : 'P'}róximo el ${date}`,
  expenseCategories: 'Categorías de gastos', incomeCategories: 'Categorías de ingresos',
  nameHead: 'Nombre', limitHead: 'Límite al mes', noLimit: 'ninguno', newCategory: 'Nueva categoría',
  categoryName: (name) => `Nombre de la categoría ${name}`, categoryLimit: (name) => `Límite mensual para ${name}`, deleteCategory: (name) => `Eliminar ${name}`, categoryIcon: (name) => `Icono de ${name}`,
  confirmCategory: (name, other) => `¿Eliminar "${name}"? Sus movimientos pasarán a "${other}".`,
  categoryAdded: 'Categoría añadida.', categoryDeleted: 'Categoría eliminada.',
  emptyName: 'Escribe un nombre para la categoría.', longName: (max) => `El nombre puede tener como máximo ${max} caracteres.`, nameTaken: (name) => `"${name}" ya existe.`,
  badLimit: 'Límite no válido: escribe un importe como 200 o 200,50.',
  csv: ['Fecha', 'Tipo', 'Categoría', 'Importe', 'Nota', 'Total compartido'],

  notSaved: 'Cambio no guardado: la memoria del teléfono está llena o bloqueada.',
  installTitle: `Añade ${APP} a la pantalla de inicio`,
  installSteps: [
    'Toca Compartir. En Safari puede estar en el menú de los tres puntos.',
    'Elige "Añadir a pantalla de inicio". Si ves la opción de abrirla como app web, déjala activada.',
    `Abre ${APP} desde el nuevo icono.`,
  ],
  installPrivacy: 'Los datos se quedan en tu teléfono: sin cuenta, y solo sale lo que tú decidas enviar.',
  brokenTitle: 'No se pueden leer los datos guardados',
  brokenText: 'No se ha modificado nada. Guarda una copia de los datos tal como están y luego restaura tu última copia de seguridad.',
  saveCopy: 'Guardar una copia', storageBlocked: 'La memoria del navegador está bloqueada.',
};

export const LANGS = { it, en, es };

/** Lingua in uso e i suoi testi. */
export let lang = 'it';
export let tr = it;
export function useLang(code) {
  lang = code;
  tr = LANGS[code];
}

/** La prima lingua del telefono che l'app conosce, altrimenti italiano. */
export const pickLang = (preferred) => preferred.map((l) => l.slice(0, 2).toLowerCase()).find((l) => Object.hasOwn(LANGS, l)) ?? 'it';
