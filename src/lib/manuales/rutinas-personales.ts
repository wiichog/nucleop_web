import type { ManualesPorRuta } from "./tipos";

/** Rutinas personales (`RutinasPersonalesPage`): el plan de UN atleta de personal. */
export const manualesRutinasPersonales: ManualesPorRuta = {
  "/panel/rutinas-personales": {
    titulo: "Rutinas personales",
    paraQue:
      "Aquí armas el plan de entrenamiento de cada atleta que toma personal: sus sesiones día por día, con los mismos bloques del WOD. El atleta lo ve en el app, en «Mi rutina personal», anota sus marcas y te deja comentarios. Solo lo ven el atleta, su trainer y los administradores del gimnasio.",
    tareas: [
      {
        titulo: "Armar un programa nuevo",
        pasos: [
          "Presiona «Nuevo programa».",
          "En «Atleta» busca a la persona por su nombre o correo.",
          "Si eres administrador, elige en «Trainer» quién le da el personal. Si lo dejas vacío, quedas tú.",
          "Ponle un «Nombre del programa» (por ejemplo «Fuerza 8 semanas»), el «Objetivo» y las fechas de «Inicio» y «Fin (opcional)».",
          "Presiona «Crear programa». Se abre el programa en borrador para que le agregues sesiones.",
        ],
        nota:
          "Un coach solo puede armarle programa a sus atletas de personal: los que tienen una sesión de personal trainer con él o un programa que ya le asignaron. Si no aparece alguien, pídele al administrador que cree el programa y te ponga como trainer.",
      },
      {
        titulo: "Agregar o editar una sesión",
        pasos: [
          "Abre el programa tocando su tarjeta.",
          "Presiona «Agregar sesión», o toca una sesión de la lista para editarla.",
          "Elige la «Fecha», un «Título (opcional)» y las «Indicaciones» del día.",
          "Presiona «Agregar bloque» por cada parte: calentamiento, fuerza, metcon… En cada bloque elige el «Tipo de bloque» y el «Score». Un bloque de carga pide la «Unidad», el «Levantamiento base» y los «Sets» y «Reps».",
          "Presiona «Crear sesión» (o «Guardar sesión» si la estabas editando).",
        ],
        nota:
          "Un bloque que ya tiene la marca del atleta no se puede quitar ni cambiarle el tipo de score, y una sesión con marcas no se puede borrar.",
      },
      {
        titulo: "Activar el programa para que el atleta lo vea",
        pasos: [
          "Abre el programa.",
          "En «Estado» elige «Activo».",
          "Al atleta le llega un aviso y el programa aparece en su app, en «Mi rutina personal».",
        ],
        nota:
          "Mientras está en «Borrador» el atleta no lo ve. Con el programa activo, cada sesión que agregas o cambias de hoy en adelante le avisa al atleta (como mucho un aviso cada 15 minutos, para no llenarlo de notificaciones mientras editas).",
      },
      {
        titulo: "Repetir trabajo: duplicar una sesión, copiar una semana o usar una plantilla",
        pasos: [
          "Para repetir una sesión: ábrela, elige la fecha en «Copiar al…» y presiona «Duplicar sesión».",
          "Para repetir una semana completa: en la lista de sesiones, junto a «Semana del…», presiona «Copiar a la semana siguiente».",
          "Para armarle el mismo plan a otro atleta (o empezar un ciclo nuevo): abre el programa, presiona «Usar como plantilla», elige «Para», el «Nombre» y la fecha en que «Empieza», y presiona «Crear copia».",
        ],
        nota:
          "Las copias llevan los mismos bloques, pero nunca las marcas ni los comentarios del atleta. La plantilla nace en borrador.",
      },
      {
        titulo: "Ver cómo le fue al atleta y responderle",
        pasos: [
          "Abre la sesión. En «Seguimiento» ves la marca de cada bloque, con sus sets, reps y nota.",
          "Si el atleta te dejó un comentario, aparece en «Comentarios». Escribe tu respuesta y presiona «Enviar»: le llega un aviso al atleta.",
          "Si hiciste la sesión con él, puedes anotar su marca en el campo de cada bloque y presionar «Anotar», y luego «Marcar como hecha». Una sesión de otro día se marca ese día, no antes.",
        ],
      },
      {
        titulo: "Terminar, archivar o borrar un programa",
        pasos: [
          "Abre el programa.",
          "En «Estado» elige «Terminado» cuando el plan acabó: el atleta lo sigue viendo en su historial, pero ya no puede anotar marcas.",
          "Elige «Archivado» para que el atleta ya no lo vea.",
          "«Borrar programa» lo quita de la lista. El historial queda guardado.",
        ],
      },
    ],
    conceptos: [
      { termino: "Borrador", detalle: "Lo estás armando. El atleta no lo ve." },
      { termino: "Activo", detalle: "El atleta lo ve, anota sus marcas y marca sus sesiones como hechas." },
      { termino: "Terminado", detalle: "El plan acabó. El atleta lo ve en su historial pero ya no anota marcas." },
      { termino: "Archivado", detalle: "Guardado para ti. El atleta ya no lo ve." },
      {
        termino: "Hecha",
        detalle:
          "El atleta (o su trainer) marcó la sesión como hecha. La primera vez le da 10 puntos de comunidad en tu gimnasio.",
      },
      {
        termino: "Privacidad",
        detalle:
          "Las marcas de una rutina personal no salen en el leaderboard ni en el feed. Otro coach del gimnasio no ve programas que no son suyos.",
      },
    ],
    problemas: [
      {
        sintoma: "No encuentro al atleta al crear el programa.",
        solucion:
          "Debe tener una membresía vigente en tu gimnasio. Si eres coach, además debe ser tu atleta de personal: pídele al administrador que cree el programa y te asigne.",
      },
      {
        sintoma: "Me dice que el bloque de carga necesita Sets x Reps o el levantamiento base.",
        solucion: "En el bloque elige el «Levantamiento base» y llena «Sets» y «Reps» (por ejemplo 5 x 3).",
      },
      {
        sintoma: "El atleta dice que no ve su rutina.",
        solucion: "Revisa que el programa esté en «Activo» y que la sesión tenga fecha de hoy o de los próximos días.",
      },
    ],
    relacionadas: [
      { label: "Atletas", href: "/panel/atletas" },
      { label: "Pagos a coaches", href: "/panel/coaches-pagos" },
    ],
  },
};
