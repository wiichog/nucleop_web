import type { ManualesPorRuta } from "./tipos";

/** Manuales del grupo «Operación» del menú. */
export const manualesOperacion: ManualesPorRuta = {
  "/panel/clases": {
    titulo: "Clases y workouts",
    paraQue:
      "Aquí se arma todo lo que pasa en el box: qué disciplinas ofreces, a qué hora se dan, quién las da, quién llegó y qué workout toca cada día. También defines los pases para visitantes.",
    tareas: [
      {
        titulo: "Crear un servicio (CrossFit, Pilates, Open Gym…)",
        pasos: [
          "Entra a la pestaña «Servicios» y presiona «Nuevo servicio».",
          "Escribe el nombre y elige un color.",
          "Ajusta «Minutos», «Cupo» y «Puntos». Los minutos y el cupo se usan como punto de partida al ponerlo en el horario.",
          "Si quieres, agrega una descripción, «Cómo funciona» y una foto. Es lo que verán tus atletas en el app.",
          "Activa «Publica rutina del día» si este servicio publica su rutina de cada día (el WOD en CrossFit, la clase del día en Pilates). Al activarlo aparece «Nombre de la rutina»: así la ven tus atletas y coaches; déjalo vacío para el automático («WOD» en CrossFit, Hybrid y Functional; «Rutina del día» en el resto).",
          "Al editar un servicio que publica rutina eliges también «Registra resultados» (el atleta sube su marca) y «Tiene ranking». En un servicio nuevo se ajustan solos: sí en CrossFit, no en Pilates. Sin resultados el atleta solo lee la rutina.",
          "Presiona «Crear servicio».",
        ],
        nota:
          "El servicio nace «Pendiente» y su tarjeta sale en amarillo. Para poder agendarlo y que lo vean tus atletas, presiona el enlace «Asígnalo a un plan →» debajo de la tarjeta (te lleva a «Planes y cuotas»), defínele su cobro (incluido o pago extra), asígnalo a un plan y actívalo.",
      },
      {
        titulo: "Hacer que un servicio sea parte de otro (Hybrid dentro de CrossFit)",
        pasos: [
          "En la pestaña «Servicios», toca el servicio (por ejemplo Hybrid).",
          "En «Es parte de» elige el programa (por ejemplo CrossFit). Para que vuelva a ser un programa propio, borra lo elegido.",
          "Presiona «Guardar».",
        ],
        nota:
          "Sigue con su propio horario y su propia rutina del día, pero ya no cuenta como programa: quien tiene CrossFit lo reserva aunque su plan solo diga «CrossFit», y en «Atletas» sus atletas cuentan dentro de CrossFit. Al elegir servicios de un plan o de un atleta solo salen los programas. Su tarjeta dice «Parte de CrossFit» y la del programa dice «Incluye …». Un programa que ya tiene servicios dentro no puede volverse parte de otro, y un servicio no puede ser parte de algo que ya es parte de otro. Si deja de ser parte de un programa y está activo, necesita su propio plan.",
      },
      {
        titulo: "Armar el horario semanal",
        pasos: [
          "Entra a la pestaña «Horario semanal». Ves la semana como en la pared del box: las horas hacia abajo y los días hacia el lado. Cada clase dice quién la da y cuántos caben.",
          "Presiona «Agregar clase», o toca un espacio vacío (+) de la cuadrícula: así el día y la hora ya vienen puestos. En el teléfono los días van uno debajo del otro y cada uno tiene su botón «+ Agregar».",
          "Elige el servicio, el coach si ya lo sabes, la hora, los minutos y el cupo.",
          "Marca los días en que se repite (puedes marcar varios a la vez).",
          "Elige desde qué fecha aplica («Desde» es obligatoria). Pon una fecha «Hasta» o deja activado «Sin fecha de fin» para que se repita siempre. Las fechas se ven día/mes/año.",
          "Presiona «Agregar» (o «Agregar 5 clases» si marcaste cinco días).",
        ],
        nota:
          "Arriba de la cuadrícula ves cuántas clases das por semana y cuántas no tienen coach. Las clases sin coach salen en amarillo. Las clases de las próximas semanas se generan solas a partir del horario. Si cambiaste varias clases y el calendario no cuadra, presiona «Regenerar calendario» y confirma en la ventana: quita las clases sobrantes que no tienen reservas y vuelve a generar las próximas semanas.",
      },
      {
        titulo: "Ver solo un servicio (filtrar las tablas)",
        pasos: [
          "En «Horario semanal» o «Clases», abre la lista «Todos los servicios» que está arriba a la derecha.",
          "Elige el servicio (por ejemplo CrossFit). Solo ves lo de ese servicio.",
          "Para volver a ver todo, presiona la ✕ de la lista.",
        ],
        nota:
          "El servicio que eliges se queda al cambiar de pestaña: si filtras CrossFit en el horario, en «Clases» también ves solo CrossFit. En «Servicios» la lista sale solo cuando tienes más de seis.",
      },
      {
        titulo: "Cambiar, copiar o quitar una clase del horario",
        pasos: [
          "En la pestaña «Horario semanal», toca la clase en la cuadrícula.",
          "Cambia el coach, la hora, los minutos o el cupo y presiona «Guardar».",
          "En «Límite de reserva» puedes darle a esa clase su propia regla: «Abre» (horas antes), «Cierra» (minutos antes) u «O cierra la noche anterior a las». Vacío, sigue la regla de todo el gimnasio. Abajo se lee cómo queda la próxima clase.",
          "Para darla también otros días, presiona «Copiar a otros días»: se abre «Agregar al horario» con todo igual; marca los días y presiona «Agregar».",
          "Para sacarla del horario, presiona «Quitar del horario» y confirma: deja de repetirse cada semana.",
        ],
        nota:
          "Esto cambia el horario de todas las semanas. Para cambiar una sola clase (por ejemplo, el coach de este lunes), hazlo en la pestaña «Clases».",
      },
      {
        titulo: "Asignar un coach a una clase",
        pasos: [
          "Entra a la pestaña «Clases» y elige el día en la tira de días de arriba. Las clases sin coach salen en amarillo.",
          "Toca la clase y presiona «Asignar coach» (o «Cambiar coach»).",
          "Elige al coach en «Coach asignado» y presiona «Guardar».",
        ],
        nota:
          "El coach de cada clase lo pones tú: tus coaches ya no piden, ceden ni dejan clases desde su app. Si uno no puede dar la suya, cámbiala aquí. Una clase sin coach dice «Sin coach asignado».",
      },
      {
        titulo: "Registrar quién llegó a una clase",
        pasos: [
          "Entra a la pestaña «Clases», elige el día y toca la clase.",
          "Muestra el QR de la clase: cada atleta lo escanea con su app para registrar su asistencia.",
          "Si alguien no puede escanear, búscalo en «Buscar a quien llegó» por nombre o por los últimos dígitos de su teléfono y presiona «Marcar presente».",
          "Abajo, en «Presentes», ves quién ya llegó.",
        ],
        nota:
          "El registro abre 30 minutos antes de que empiece la clase y cierra a las 23:59 del día de la clase. El QR solo se muestra hasta una hora después de que termina: después, marca a quien llegó con «Marcar presente». Fuera de esa ventana solo se ve lo que ya quedó registrado. A quien reservó y nadie marcó se le pone No Show después de medianoche.",
      },
      {
        titulo: "Cancelar o eliminar una clase",
        pasos: [
          "Entra a la pestaña «Clases», elige el día y toca la clase.",
          "Presiona «Cancelar clase» para cancelarla avisando a los atletas que habían reservado (te pide confirmar: no se puede deshacer), o «Eliminar» para borrarla del calendario.",
        ],
        nota:
          "Una clase que ya empezó ya no se puede cancelar, eliminar ni cambiar de coach: solo se consulta su asistencia.",
      },
      {
        titulo: "Publicar el workout del día",
        pasos: [
          "Entra a la pestaña «Workout». Arriba eliges el programa (CrossFit, Pilates…) y ves su semana. Los días que faltan por programar salen en amarillo.",
          "Presiona «Programar» en el día, o el botón «Programar» de arriba (abre el primer día que falta).",
          "Revisa la «Fecha» y el «Programa». Cada workout es de un programa y solo lo ven las clases de ese programa ese día: una clase de Functional o Hybrid sin workout propio no muestra el de CrossFit. «General (todo el gimnasio)» solo aparece si tu gimnasio no tiene programas con workout. En «Programa» solo salen los servicios con «Publica rutina del día» activado (se activa en «Servicios»). La ventana se titula con el nombre de la rutina del programa elegido: «WOD · …» en CrossFit, «Rutina del día · …» en Pilates.",
          "Revisa el «Título»: se llena solo con el programa y la fecha («CrossFit - Lun, 16 Nov») y cambia si cambias la «Fecha» o el «Programa». Si quieres otro nombre (por ejemplo «Murph»), escríbelo: desde ahí ya no cambia solo. Para regresar al nombre automático presiona «Volver al automático».",
          "Arma los bloques: pega la rutina en «Pega el texto de la rutina (opcional)» y presiona «Armar bloques desde el texto», o agrégalos uno por uno con «Agregar bloque». Necesitas al menos un bloque.",
          "Deja activado «Publicar ya» para que tus atletas lo vean de una vez, o desactívalo para guardarlo como borrador.",
          "Presiona «Publicar WOD» (o «Publicar rutina del día», según cómo se llame la rutina de ese programa; «Guardar borrador» si apagaste «Publicar ya»). Aparece en su día de la semana.",
        ],
        nota:
          "La rutina se guarda solo en bloques: cada bloque lleva su título, su texto y su score. Lo que pegas en «Pega el texto de la rutina (opcional)» es solo una ayuda para armarlos y no se guarda; si presionas publicar sin ningún bloque, te avisa «Arma la rutina con al menos un bloque.». Hay un solo workout por programa y fecha, y lo comparten todas las clases de ese día: si ese día ya tiene uno, la ventana te lo dice y te ofrece «Editar». Tus coaches también pueden subirlo desde el app, salvo a quien le apagues «Sube el workout» en Coaches.",
      },
      {
        titulo: "Armar el workout por bloques (Fuerza A, Fuerza B, Metcon)",
        pasos: [
          "En la ventana del workout, en «Bloques», presiona «Agregar bloque» por cada parte. Necesitas al menos un bloque para crear el workout.",
          "En cada bloque escribe el «Título» y el «Texto», y elige el «Tipo de bloque» y su «Score». Cada bloque con score tiene su propio board, así tus atletas anotan la Fuerza A y la Fuerza B por separado.",
          "Si el bloque es de carga, revisa la «Unidad» (viene en «lb»; cámbiala a «kg» si programas en kilos; se puede cambiar aunque el WOD ya tenga scores: al guardar se convierten, 100 kg pasan a 220.5 lb) y elige el «Levantamiento base» (por ejemplo «Back squat»; es obligatorio: con él los atletas ven sus porcentajes y su PR se actualiza solo).",
          "En un bloque de carga llena también «Scoring»: los «Sets» y las «Reps» del peso que se anota. «5 x 3 subiendo hasta pesado» es 5 en «Sets» y 3 en «Reps»; un 1RM es 1 x 1. Es obligatorio: sin él te avisa «… es de carga: indica Sets x Reps (p. ej. 5 x 3).». Los Sets van de 1 a 99 y las Reps de 1 a 30. A tus atletas se les llena su score con esos Sets x Reps y pueden cambiarlos si hicieron otra cosa.",
          "Activa «Board principal del día» en el bloque que más importa: es el que se muestra primero. Ordena los bloques con las flechas ↑ y ↓.",
          "Si un bloque es un workout de referencia (Fran, Murph…), márcalo como «Benchmark»: cuando un atleta mejora su marca se publica un PR en el feed.",
          "Presiona «Publicar WOD» o «Publicar rutina del día» (o «Guardar borrador»).",
        ],
        nota:
          "Con el levantamiento elegido, lo que anota cada atleta cuenta para su RM estimado y su tabla de porcentajes en el app. Un bloque que ya tiene scores no se puede quitar ni cambiar de tipo de score. Un bloque de carga de antes de «Scoring» que nunca tuvo Sets x Reps se sigue guardando sin ellos; una vez que los pones, ya no se pueden dejar vacíos.",
      },
      {
        titulo: "Pegar la rutina completa y armar los bloques solos",
        pasos: [
          "Copia la rutina del día tal como la tienes escrita (con «Warmup», «Weightlifting (Power Clean)», «Fuerza:», «Custom Metcon (Tiempo)», «Workout:»…) y pégala en «Pega el texto de la rutina (opcional)».",
          "Presiona «Armar bloques desde el texto». Sale un bloque por cada encabezado, con su texto y su «Score»: la fuerza por carga con su «Levantamiento base», el metcon por tiempo, y el calentamiento sin score.",
          "Revisa cada bloque: el título, el «Score», la «Unidad», el «Levantamiento base» y los «Sets» x «Reps» de «Scoring» (obligatorios en los de carga; si la rutina dice «5x3» ya vienen llenos). Corrige lo que haga falta.",
          "Presiona «Publicar WOD» o «Publicar rutina del día» (o «Guardar» si lo estás editando).",
        ],
        nota:
          "El texto pasa a los bloques; en la caja queda solo lo que va antes del primer encabezado, y eso no se guarda. Si no te convence, presiona «Deshacer» antes de guardar. Cada encabezado tiene que ir en su propia línea. Un workout cuyos bloques ya tienen scores no se puede rearmar: edita esos bloques a mano.",
      },
      {
        titulo: "Cambiar un workout ya creado o partirlo en bloques",
        pasos: [
          "En la semana, presiona «Editar» en el día del workout.",
          "Cambia el «Título» o los bloques y presiona «Guardar». Si borras el título, vuelve al automático.",
          "Si es un workout de antes de los bloques, su texto aparece en «Texto del workout»: presiona «Armar bloques desde el texto» para pasarlo a bloques.",
        ],
        nota:
          "Si un workout de un solo score ya tiene scores y lo partes en bloques, esos scores quedan en el bloque principal. Al guardar un workout viejo ya con bloques, su texto de antes deja de mostrarse (ya vive en los bloques). Un workout que tiene bloques no se puede quedar sin ninguno.",
      },
      {
        titulo: "Ver la programación de la semana y semanas anteriores",
        pasos: [
          "En la pestaña «Workout» ves la semana del programa elegido arriba, de lunes a domingo, con cada workout completo bloque por bloque.",
          "Usa las flechas ‹ y › para moverte de semana, y «Hoy» para volver a la actual.",
          "En un día sin workout, presiona «Programar»: se abre la ventana con esa fecha.",
        ],
        nota:
          "Cada día dice si su workout está «Publicado», en «Borrador» o «Programado» (se publica solo el día que toca). El día de hoy va marcado con «Hoy».",
      },
      {
        titulo: "Publicar, despublicar o borrar un workout",
        pasos: [
          "En la pestaña «Workout», busca el día del workout en la semana.",
          "Usa «Publicar» para mostrarlo en el app. «Despublicar» (a la derecha, junto a «Eliminar») lo oculta y te pide confirmar; «Editar» nunca lo oculta.",
        ],
      },
      {
        titulo: "Ver el tablero de scores o cargar uno a mano",
        pasos: [
          "En la pestaña «Workout», presiona «Board» en el día del workout (sale cuando algún bloque tiene score).",
          "Para cargar un score, elige al atleta, escribe su score (por ejemplo 3:21 o 120) y la modalidad (Rx+, Rx o Scaled), y presiona «Registrar».",
          "Si el bloque es de carga, puedes anotar también «Sets» y «Reps»: con cuántas series y repeticiones movió ese peso. Si los dejas vacíos se guardan los que programaste en el bloque. En el board se ve junto al score («105 5×2»); el ranking sigue siendo por peso.",
          "Si el atleta le adjuntó una foto o un video a su score desde el app, sale junto a su score: presiona la miniatura o «▶ Video» para abrirlo.",
          "Con «Board por clase» puedes ver solo los resultados de una hora del día.",
          "Si el workout tiene bloques, elige arriba el bloque cuyo board quieres ver; el score que registres va a ese bloque.",
        ],
      },
      {
        titulo: "Permitir o no reservar clases futuras",
        pasos: [
          "Entra a la pestaña «Clases».",
          "Debajo del título, activa o desactiva «Reservar días futuros».",
        ],
        nota: "Si lo desactivas, tus atletas solo podrán reservar las clases del día.",
      },
      {
        titulo: "Abrir cada clase para reservar unas horas antes",
        pasos: [
          "Entra a la pestaña «Clases».",
          "Debajo del título, en «Las reservas abren», escribe las horas (por ejemplo 12) y presiona Enter o haz clic fuera del campo.",
          "Para quitarlo, borra el número y haz clic fuera del campo.",
        ],
        nota:
          "Con 12, la clase de las 5:00 a. m. se puede reservar desde las 5:00 p. m. del día anterior, y la de las 11:00 a. m. desde las 11:00 p. m. Mientras tenga horas, manda esta regla y «Reservar días futuros» queda apagado; vacío, todo funciona como antes.",
      },
      {
        titulo: "Cerrar las reservas antes de la clase",
        pasos: [
          "Entra a la pestaña «Clases».",
          "Debajo del título, en «Cierre de reservas», presiona «Cambiar cierre».",
          "En «Clases de la mañana: cierran la noche anterior a las», escribe la hora (por ejemplo 22:00, las 10 de la noche).",
          "En «Son de la mañana las que empiezan antes de las», escribe la hora en que termina la mañana (por ejemplo 12).",
          "En «Las demás clases cierran», escribe los minutos (por ejemplo 60 para una hora antes).",
          "Presiona «Guardar cierre».",
        ],
        nota:
          "Con 10:00 p. m., 12 y 60, la clase de las 6:00 a. m. se reserva hasta las 10:00 p. m. del día anterior, y la de las 6:00 p. m. hasta las 5:00 p. m. Pasada esa hora el atleta ve que las reservas cerraron. Si una clase de la mañana todavía no abre a las 10:00 p. m. (por las horas de «Las reservas abren»), esa clase cierra con los minutos, como las demás. Para quitar el cierre, deja los campos vacíos y guarda. Debajo de «Cierre de reservas» se lee la regla que tienes puesta.",
      },
      {
        titulo: "Poner un límite de reserva distinto a una clase",
        pasos: [
          "Para todas las semanas: en la pestaña «Horario semanal», toca la clase en la cuadrícula y llena «Límite de reserva». Presiona «Guardar».",
          "Para una sola fecha: en la pestaña «Clases», elige el día, toca la clase y presiona «Límite de reserva».",
          "Escribe «Abre» (horas antes de la clase), «Cierra» (minutos antes) o «O cierra la noche anterior a las» (por ejemplo 23:00). Deja vacío lo que quieras igual que el gimnasio.",
          "Presiona «Guardar límite» (o «Guardar» en el horario).",
        ],
        nota:
          "La regla de la clase manda sobre la del horario, y la del horario sobre la del gimnasio. Si pones un cierre en la clase, reemplaza al cierre del gimnasio solo para esa clase. Al tocar una clase en «Clases» se lee «Se puede reservar desde … · cierra …» con lo que de verdad aplica. El cierre solo frena al atleta: tú, recepción y el coach pueden seguir anotando gente en la lista de asistencia. Si «O cierra la noche anterior a las» cae antes de que la clase abra, no te deja guardar: súbele a «Abre» o usa «Cierra» en minutos.",
      },
      {
        titulo: "Crear un pase para visitantes (drop-in)",
        pasos: [
          "Entra a la pestaña «Drop-ins / Pases» y presiona «Nuevo pase».",
          "Elige el tipo (una clase, un día, una semana, open gym, clase especial o prueba gratuita).",
          "Si quieres, ponle un nombre (por ejemplo «Pase de día») y escribe el precio en quetzales.",
          "Presiona «Crear pase».",
        ],
        nota:
          "El visitante compra el pase desde el app de Nucleo. Para cambiar el precio o apagarlo, toca su tarjeta: cambia lo que necesites o desactiva «Activo», y presiona «Guardar».",
      },
    ],
    conceptos: [
      {
        termino: "Servicio",
        detalle:
          "Una disciplina que ofreces (CrossFit, Pilates, Open Gym). Se define una vez y se reutiliza en el horario.",
      },
      {
        termino: "Pendiente / Activo (servicio)",
        detalle:
          "Pendiente: todavía no tiene cobro ni plan, así que no se puede agendar ni lo ven tus atletas. Se activa en «Planes y cuotas».",
      },
      {
        termino: "Activo / Inactivo (servicio)",
        detalle: "Prende o apaga un servicio sin borrarlo: toca su tarjeta y usa «Activo». Los inactivos salen atenuados al final.",
      },
      {
        termino: "Horario semanal",
        detalle:
          "La plantilla que se repite cada semana. A partir de ella se generan las clases de las próximas semanas.",
      },
      {
        termino: "Tira de días",
        detalle:
          "La semana arriba de la lista de clases, con cuántas clases tiene cada día. Las flechas cambian de semana; hacia atrás llega a los últimos 60 días.",
      },
      {
        termino: "Sin coach asignado / Sin workout",
        detalle:
          "Clases del día elegido a las que les falta coach (salen en amarillo; el coach lo asignas tú), o de hoy que llevan workout y aún no tienen uno publicado. El número aparece junto al título «Clases».",
      },
      {
        termino: "Workout del día",
        detalle:
          "El entrenamiento que toca en una fecha para un programa, armado por bloques. Los atletas solo ven los publicados; los borradores no.",
      },
      {
        termino: "Programa",
        detalle:
          "El servicio al que pertenece un workout (CrossFit, Hybrid…). Solo lo ven las clases de ese programa. «General» existe únicamente en un gimnasio sin programas con workout.",
      },
      {
        termino: "Score",
        detalle:
          "Cómo se mide un bloque: por tiempo (gana el menor), AMRAP, rounds + reps, carga, EMOM o puntos (gana el mayor). Un bloque sin score (el calentamiento) no tiene board.",
      },
      {
        termino: "Rx+ / Rx / Scaled",
        detalle:
          "La modalidad en que el atleta hizo el workout (Rx+ es más pesado o más difícil que lo programado). A igual score, el tablero ordena Rx+, luego Rx, Scaled y al final Foundations (la de los resultados viejos).",
      },
      {
        termino: "Benchmark",
        detalle:
          "Un bloque de referencia (Fran, Murph…). Cuando un atleta mejora su marca en él, se publica un PR en el feed.",
      },
      {
        termino: "Visitante con drop-in",
        detalle: "Alguien que entró con un pase temporal, sin ser socio del gimnasio.",
      },
      {
        termino: "Pagar esta clase como extra",
        detalle:
          "Solo aparece con coaches de salario fijo: les suma un monto aparte por dar esa clase.",
      },
    ],
    problemas: [
      {
        sintoma: "No puedo elegir mi servicio al armar el horario.",
        solucion:
          "El servicio sigue «Pendiente». Ve a «Planes y cuotas», defínele su cobro, asígnalo a un plan y actívalo.",
      },
      {
        sintoma: "Agregué una franja y no veo las clases en el calendario.",
        solucion:
          "Revisa que la fecha «Desde» ya haya llegado y presiona «Regenerar calendario» en la pestaña «Horario semanal».",
      },
      {
        sintoma: "Me salió un error a la mitad al agregar varios días.",
        solucion:
          "Los días que sí se crearon se quitan solos de la selección. Revisa el mensaje, corrige y presiona «Agregar» otra vez: no se duplican.",
      },
      {
        sintoma: "El botón «Marcar presente» está apagado.",
        solucion:
          "Debajo del nombre se explica por qué. Si dice «Requiere pase», la persona no es socia y necesita comprar un pase drop-in desde el app.",
      },
      {
        sintoma: "No puedo registrar asistencia.",
        solucion:
          "El registro abre 30 minutos antes de la clase y cierra a las 23:59 del día de la clase. Si dice «La asistencia de esta clase ya cerró.», la clase es de un día anterior.",
      },
      {
        sintoma: "Pilates (u otra disciplina) no sale en «Programa» al publicar la rutina.",
        solucion:
          "Solo salen los servicios activos que publican rutina. En la pestaña «Servicios», abre el servicio, activa «Publica rutina del día» y presiona «Guardar». La ventana de publicar te lo recuerda debajo de «Programa».",
      },
      {
        sintoma: "En el celular toqué la «Fecha» y el calendario tapaba los botones.",
        solucion:
          "Ya no pasa: el calendario se cierra al tocar cualquier otra parte de la ventana. Si eliges un día, también se cierra.",
      },
      {
        sintoma: "Me dice que ya existe un workout para ese día.",
        solucion:
          "Solo hay uno por programa y fecha. Al elegir esa fecha y ese programa, el formulario te ofrece «Editar»; también lo encuentras en su día, en la semana de abajo.",
      },
      {
        sintoma: "Un coach me dice que no puede subir el workout.",
        solucion:
          "En Coaches, revisa que tenga activado «Sube el workout». Apagado, el coach solo puede ver la programación.",
      },
      {
        sintoma: "Mis atletas no ven el workout.",
        solucion:
          "Revisa en su día, en la semana de abajo, que diga «Publicado»; si dice «Borrador», presiona «Publicar».",
      },
      {
        sintoma: "Ya no me aparecen «Coach», «Cancelar» ni «Eliminar» en una clase.",
        solucion:
          "La clase ya empezó. A partir de ese momento solo se consulta su asistencia.",
      },
    ],
    relacionadas: [
      { label: "Planes y cuotas", href: "/panel/planes" },
      { label: "Coaches", href: "/panel/coaches" },
      { label: "Pagos a coaches", href: "/panel/coaches-pagos" },
    ],
  },
};
