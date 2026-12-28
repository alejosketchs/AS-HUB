// Reflexiones originales en español, inspiradas en temas de crecimiento personal del Seminario Phoenix.
// No son citas textuales ni se atribuyen a Brian Tracy.
// Referencia temática: https://www.briantracy.com/catalog/power-of-personal-achievement-home-study-program
const groups = [
  [
    "claridad",
    [
      "Las metas que puedes describir con precisión también se pueden planear con precisión.",
      "Antes de llenar el día de ocupaciones, elige el resultado que quieres ver al anochecer.",
      "Una ilusión se vuelve un proyecto cuando sabes qué hacer mañana para acercarte a ella.",
      "Escribe lo que deseas conseguir para que tu atención tenga un lugar concreto al que regresar.",
      "Si el rumbo está claro, cambiar de estrategia no significa haber perdido el norte.",
      "No confundas tener muchas ideas con haber tomado una decisión.",
      "Define qué es suficiente antes de empezar: así reconocerás el momento de terminar.",
      "La visión de tu futuro merece al menos una acción en el presente.",
      "Una meta con fecha te invita a negociar con el calendario y no solamente con tus ganas.",
      "Cada objetivo importante necesita un lugar en tu semana.",
      "Pregúntate por qué quieres algo antes de invertir tus mejores horas en conseguirlo.",
      "Tu vida no necesita todos los destinos posibles; necesita destinos elegidos por ti.",
      "El camino se vuelve visible cuando dejas escrito el siguiente movimiento.",
      "Si el plan de hoy falló, revisa el método sin renunciar al motivo.",
      "Revisa tus prioridades antes de decir que no tienes tiempo.",
      "Haz que tus metas sean lo bastante concretas para saber cuándo las has alcanzado.",
      "Deja que tus decisiones pequeñas tengan la misma dirección que tus sueños grandes.",
      "Una visión útil inspira y, al mismo tiempo, permite comprobar el progreso.",
      "El día tiene límites; tus elecciones le pueden dar sentido.",
      "Un plan sencillo que recuerdas suele servir más que un plan perfecto que nunca abres."
    ]
  ],
  [
    "autoconcepto",
    [
      "Trátate como alguien a quien estás aprendiendo a cuidar bien.",
      "No necesitas demostrar tu valor cada vez que intentas algo difícil.",
      "La identidad que construyes también se alimenta de las promesas que sí te cumples.",
      "Tus capacidades de hoy no son una descripción definitiva de tus capacidades futuras.",
      "Háblate de forma que te permita corregir un error sin perder el deseo de aprender.",
      "No permitas que la opinión de un día gris decida quién eres.",
      "Tu confianza puede crecer a medida que acumulas pruebas de que sabes avanzar.",
      "Una duda es una invitación a prepararte, no un veredicto sobre tu talento.",
      "El respeto por ti mismo empieza también en las cosas que haces cuando nadie mira.",
      "Ser principiante en una habilidad no disminuye tus otras fortalezas.",
      "Piensa en la persona que quieres cultivar, no solamente en los premios que espera recibir.",
      "Puedes reconocer tus límites actuales y continuar trabajando en ampliarlos.",
      "Observa tus logros recientes con la misma atención con que observas tus errores.",
      "Tu conversación interior debe ayudarte a encontrar una salida, no a construir otra barrera.",
      "Cambiar de opinión después de aprender es una señal de lucidez.",
      "No cedas el timón de tu autoestima a la reacción de otras personas.",
      "Es válido querer mejorar sin convertir la mejora en condición para merecer cariño.",
      "Los hábitos que eliges son pequeñas evidencias sobre quién estás llegando a ser.",
      "Tu historia explica algunas dificultades; no tiene que escribir todas tus decisiones.",
      "Mide tu progreso desde el lugar donde empezaste, no desde el lugar donde empezó otro."
    ]
  ],
  [
    "responsabilidad",
    [
      "Reconocer lo que depende de ti es una forma de recuperar energía.",
      "Escoge una respuesta que te ayude, incluso cuando no hayas podido escoger la situación.",
      "La libertad crece cuando te haces cargo de las decisiones que sí puedes tomar.",
      "Antes de buscar culpables, encuentra una parte del problema que puedas resolver.",
      "No puedes controlar cada resultado, pero sí preparar mejor tu próximo intento.",
      "Deja de esperar que el momento ideal haga el trabajo que puedes empezar ahora.",
      "Una promesa realista es más honesta que una ambición imposible de sostener.",
      "Si algo salió mal, convierte el dato en una decisión útil.",
      "Puedes aceptar una consecuencia sin convertirla en una condena permanente.",
      "Tus elecciones son importantes incluso cuando sus efectos tardan en notarse.",
      "Pedir ayuda a tiempo también es asumir responsabilidad.",
      "No es necesario ganar todas las discusiones para vivir de acuerdo con tus principios.",
      "Una disculpa sincera vale más cuando viene acompañada de un cambio concreto.",
      "Observa la diferencia entre una explicación y una excusa que te deja inmóvil.",
      "En vez de lamentar la puerta cerrada, averigua si existe una entrada distinta.",
      "Tu influencia comienza en la siguiente acción que eliges realizar.",
      "Cuida con responsabilidad los compromisos que aceptas con entusiasmo.",
      "Cada obstáculo permite preguntarte qué necesitas aprender o reorganizar.",
      "El presente ofrece un margen de acción que el pasado ya no tiene.",
      "Decide con información, actúa con intención y revisa con humildad."
    ]
  ],
  [
    "tiempo",
    [
      "Protege las primeras horas disponibles para aquello que realmente importa.",
      "Antes de decir sí a una actividad, considera qué tarea importante podría desplazar.",
      "Un bloque breve de atención completa puede cambiar el ritmo de toda una mañana.",
      "El calendario refleja mejor tus prioridades que la lista de cosas que esperas hacer algún día.",
      "Deja espacio para pensar antes de llenar cada hueco con otra obligación.",
      "Agrupa tareas semejantes para ahorrar el costo de cambiar de enfoque.",
      "Cuando tengas demasiadas opciones, empieza por la que habilite más avances después.",
      "El descanso programado también protege el tiempo que dedicas al trabajo importante.",
      "Una reunión contigo mismo puede merecer tanta puntualidad como una reunión con otro.",
      "La urgencia ajena no elimina automáticamente el valor de tu propio plan.",
      "Termina una unidad de trabajo antes de buscar otra fuente de movimiento.",
      "Reserva minutos para revisar tu planificación y podrás evitar horas de improvisación.",
      "Cuando una tarea parezca enorme, elige un intervalo pequeño para atenderla.",
      "Una agenda llena no garantiza una jornada bien aprovechada.",
      "Simplifica los pasos que repites a diario y recupera tiempo para crear.",
      "Apaga una distracción antes de pedirle a tu mente que se concentre más.",
      "Empieza el bloque creativo antes de entrar en el flujo interminable de mensajes.",
      "No asignes el mismo peso a todo lo que aparece en tu lista.",
      "Las horas libres se vuelven valiosas cuando tienen un propósito escogido.",
      "Una decisión a tiempo puede ahorrarte muchas decisiones apresuradas después."
    ]
  ],
  [
    "disciplina",
    [
      "Haz hoy una versión pequeña del hábito que deseas conservar durante años.",
      "No esperes sentirte preparado para practicar algo que precisamente te prepara.",
      "La rutina más valiosa es la que puedes repetir aun en una jornada normal.",
      "Un esfuerzo constante encuentra oportunidades que un impulso aislado nunca alcanza.",
      "Entrena la capacidad de empezar sin negociar durante media hora contigo mismo.",
      "Si un hábito se rompe un día, reanúdalo en la próxima oportunidad.",
      "Prepara tu entorno para que la elección deseada sea más fácil de tomar.",
      "La motivación puede iniciar una sesión; una estructura sencilla permite completarla.",
      "Cumplir un compromiso pequeño hoy puede darte seguridad para asumir uno mayor mañana.",
      "Un objetivo sostenible respeta tus necesidades de recuperación.",
      "La práctica repetida no es aburrida cuando puedes observar lo que está mejorando.",
      "Cuida tu sueño: la constancia necesita una mente capaz de concentrarse al día siguiente.",
      "Haz visible el progreso para recordar por qué estás repitiendo el esfuerzo.",
      "Terminar lo que decidiste empezar enseña más que imaginar un resultado fantástico.",
      "Elige una dificultad que puedas afrontar hoy y ve aumentando su tamaño.",
      "Las acciones consistentes son más convincentes que las declaraciones grandiosas.",
      "Si no puedes seguir el ritmo habitual, busca una versión mínima que sí puedas hacer.",
      "La paciencia es una habilidad que se ejercita mientras avanzas sin ver aún el resultado.",
      "Cultiva un sistema que funcione incluso cuando baje tu entusiasmo.",
      "Una buena disciplina deja espacio para vivir, no solamente para producir."
    ]
  ],
  [
    "aprendizaje",
    [
      "Lee para descubrir algo que puedas pensar de una manera nueva.",
      "Estudiar un concepto implica encontrar una forma de explicártelo con tus propias palabras.",
      "La curiosidad mantiene abiertas puertas que la certeza prematura suele cerrar.",
      "Una pregunta hecha con atención puede mejorar toda una sesión de estudio.",
      "El error observado con cuidado es una fuente de información para el próximo ensayo.",
      "Practicar lentamente también es una manera de aprender a tocar con soltura.",
      "Relaciona una idea nueva con algo que ya conoces y será más fácil recordarla.",
      "Tu inteligencia también se construye con el tiempo que reservas para comprender.",
      "El aprendizaje se vuelve más útil cuando cambia alguna de tus acciones.",
      "Vuelve a un pasaje difícil después de descansar; tal vez lo entiendas desde otro ángulo.",
      "Probar una idea vale más que limitarse a coleccionar explicaciones sobre ella.",
      "Anota lo que te sorprende antes de que la novedad desaparezca.",
      "Cuando una técnica te funciona, estudia por qué para poder adaptarla.",
      "Pedir una explicación no demuestra ignorancia voluntaria, sino deseo de entender.",
      "La experiencia no se convierte automáticamente en aprendizaje; necesita reflexión.",
      "Dale un propósito a tus lecturas sin quitarles el placer de descubrir.",
      "Una habilidad se fortalece en los detalles que aún te cuestan.",
      "Reserva tiempo para repasar, no solamente para consumir información nueva.",
      "El conocimiento que compartes con claridad también se afianza en ti.",
      "Puedes construir criterio escuchando perspectivas que no coinciden con la tuya."
    ]
  ],
  [
    "creatividad",
    [
      "Una página acabada abre más caminos que cien viñetas imaginadas.",
      "Reserva un lugar para crear antes de decidir si el resultado será extraordinario.",
      "Una canción empieza a existir cuando eliges cómo suena su primer compás.",
      "No es necesario que un boceto impresione para que cumpla su función.",
      "Las restricciones creativas pueden ayudarte a descubrir soluciones que no habías considerado.",
      "Confía en tu voz artística lo suficiente para dejar que otras personas la escuchen.",
      "El arte mejora con decisiones concretas, no solo con comparaciones lejanas.",
      "Distingue la crítica que ilumina un problema de la que solo expresa un gusto distinto.",
      "Diseña una jornada que permita avanzar una escena y no únicamente imaginar la obra completa.",
      "Que una idea no funcione en esta versión no significa que debas descartarla para siempre.",
      "La técnica y la imaginación pueden entrenarse juntas sin que una reemplace a la otra.",
      "Una obra termina de crecer cuando sale de tus archivos y encuentra a su público.",
      "Haz tiempo para experimentar sin exigirte que cada prueba se convierta en producto.",
      "Las historias que quieres contar merecen el tiempo que con frecuencia regalas a las distracciones.",
      "Tu estilo artístico puede evolucionar sin abandonar las cosas que amas de él.",
      "Una limitación bien elegida puede dar carácter a un dibujo o una composición.",
      "Aprende a cerrar una versión para que exista espacio mental para la siguiente.",
      "No existe una garantía de recepción; sí existe la posibilidad de dedicarle cuidado a tu oficio.",
      "La imaginación también necesita materiales, descanso y horas de trabajo.",
      "Crear es practicar el acto de convertir algo interno en una experiencia compartida."
    ]
  ],
  [
    "dinero y valor",
    [
      "Una meta de ingresos vale más cuando la conviertes en un modelo de trabajo viable.",
      "Conoce el costo de tus productos antes de decidir qué beneficio esperas obtener.",
      "Una venta no es solo un resultado financiero; también es una persona que encontró valor en lo que hiciste.",
      "Usa tus números para tomar decisiones y no como medida de tu valor personal.",
      "La estabilidad se construye también con decisiones que no producen aplausos inmediatos.",
      "Una oferta clara facilita que quien admira tu trabajo pueda apoyarlo.",
      "Dedica atención a los ingresos y a los costos antes de reinvertir lo obtenido.",
      "La capacidad de entregar un producto a tiempo ayuda a construir confianza.",
      "Aprende a comunicar el valor de tu obra sin prometer resultados que no controlas.",
      "Antes de ampliar un negocio, averigua qué parte del modelo ya funciona.",
      "Puedes querer prosperidad sin perder la generosidad en tus decisiones.",
      "Un presupuesto realista te muestra qué oportunidades existen y cuáles necesitan preparación.",
      "Un precio justo debe permitirte cuidar tanto el producto como el proceso que lo hace posible.",
      "El dinero que ahorras ofrece margen para decisiones futuras.",
      "Una conversación honesta con un cliente puede enseñarte dónde mejorar tu propuesta.",
      "La reputación profesional crece con la calidad de las entregas y el cumplimiento de acuerdos.",
      "Un plan de ventas no necesita exagerar si explica con claridad lo que ofrece.",
      "Revisa tus gastos de forma tranquila para que los números no tengan que sorprenderte.",
      "Cada proyecto rentable necesita mantener a las personas que lo hacen posible.",
      "Vender tu arte puede ser una manera de darle continuidad a tu capacidad de crear."
    ]
  ],
  [
    "bienestar",
    [
      "Tu cuerpo merece cuidado hoy, no después de que hayas alcanzado todas tus metas.",
      "Come pensando en cómo quieres sentirte durante el resto del día.",
      "El entrenamiento es una oportunidad para cultivar fuerza, no un castigo.",
      "Una caminata breve puede ayudarte a recuperar presencia cuando la mente va demasiado rápido.",
      "Organiza tu jornada para incluir la recuperación que permite volver mañana.",
      "No reduzcas el bienestar a un único número: observa la energía, el sueño y el ánimo.",
      "Preparar una comida que te nutra puede ser un gesto cotidiano de respeto.",
      "Escuchar señales de cansancio también forma parte de un entrenamiento consistente.",
      "Come con atención y date el tiempo de disfrutar lo que has preparado.",
      "La salud es un proyecto que merece continuidad, no solamente entusiasmo estacional.",
      "Tu mejor ritmo es aquel que todavía te deja ganas y fuerzas para continuar mañana.",
      "No midas tu fortaleza exclusivamente por lo mucho que puedes aguantar.",
      "Las pausas conscientes hacen espacio para reconocer lo que necesitas.",
      "La planificación de una vida activa incluye tanto movimiento como descanso.",
      "Encuentra placer en las pequeñas mejoras que vas notando en tu cuerpo.",
      "Suavizar una exigencia excesiva a veces permite mantener una buena costumbre.",
      "Reservar tiempo para la salud es una decisión que acompaña tus demás proyectos.",
      "Una buena comida y una noche de sueño también pueden mejorar tu jornada creativa.",
      "Respeta la dificultad de cambiar hábitos y celebra los pasos que ya sostienes.",
      "El bienestar crece con cuidados repetidos y decisiones que puedes mantener."
    ]
  ],
  [
    "relaciones",
    [
      "Llama a alguien importante para ti antes de que la conversación se vuelva otro pendiente.",
      "Escuchar sin preparar una respuesta inmediata es una forma de estar presente.",
      "El éxito resulta más habitable cuando existe espacio para compartirlo.",
      "No des por sentado el tiempo que otras personas eligen pasar contigo.",
      "Pregunta cómo está alguien y haz lugar para una respuesta verdadera.",
      "Un gesto pequeño de atención puede volver importante una jornada ordinaria.",
      "Cuida tus vínculos con acciones frecuentes en lugar de confiar solo en buenas intenciones.",
      "Puedes reservar un espacio para tus sueños sin cerrar el espacio que tienen tus seres queridos.",
      "Las relaciones cercanas necesitan tanto conversaciones honestas como momentos ligeros.",
      "Expresar gratitud permite que otra persona sepa que su presencia ha tenido sentido.",
      "Una amistad se alimenta también de encuentros que no esperan una ocasión especial.",
      "No pospongas todas las conversaciones valiosas hasta que termine el trabajo.",
      "El cariño no requiere que adivines lo que la otra persona necesita; puedes preguntárselo.",
      "Ser amable contigo mismo y ser considerado con los demás son fortalezas compatibles.",
      "Deja el teléfono a un lado cuando quieras regalarle a alguien tu atención completa.",
      "La confianza crece cuando lo que haces acompaña lo que dices.",
      "Reconocer una diferencia no exige convertirla en una pelea.",
      "Celebra los avances de tus amigos sin usarlos como comparación con tus propios logros.",
      "La alegría compartida también merece un lugar en tus planes del año.",
      "Las palabras de afecto valen más cuando encuentran su forma en el trato cotidiano."
    ]
  ],
  [
    "coraje",
    [
      "La valentía puede empezar con prepararte para algo que todavía te da nervios.",
      "Antes de dar un salto importante, reúne información suficiente para hacerlo con criterio.",
      "El miedo no siempre señala un peligro real; a veces señala una habilidad pendiente.",
      "Aprende a diferenciar la prudencia de la costumbre de evitar todo desafío.",
      "Un paso cuidadoso hacia lo desconocido puede ampliar tu mundo.",
      "El vuelo comienza mucho antes del despegue: en el aprendizaje y en el respeto por las condiciones.",
      "Una dificultad superada deja información y confianza para retos posteriores.",
      "No necesitas ocultar tu nerviosismo para actuar con determinación.",
      "Los desafíos importantes merecen preparación, compañía experta y paciencia.",
      "Cada vez que practicas una respuesta a un problema, amplías tus opciones.",
      "Puedes reconocer que la incertidumbre existe y aun así decidir avanzar con cuidado.",
      "Escoge aventuras que despierten curiosidad sin exigir que ignores tus límites.",
      "La confianza en una habilidad se fortalece cuando sabes qué hacer si algo cambia.",
      "Atreverse también puede significar pedir una evaluación antes de intentarlo solo.",
      "Hay sueños que se vuelven más grandes cuando aprendes a realizarlos de forma responsable.",
      "Tu primera experiencia no tiene que ser una hazaña; puede ser una buena lección.",
      "Si una vía te parece insegura, encontrar una alternativa es también una decisión valiente.",
      "Respeta el proceso necesario para convertir un anhelo en una capacidad real.",
      "Recuerda que los retrasos pueden ofrecer tiempo adicional para mejorar la preparación.",
      "Los retos elegidos con conciencia pueden renovar tu forma de ver el mundo."
    ]
  ],
  [
    "acción y enfoque",
    [
      "Pon la atención en el siguiente paso que produce un resultado observable.",
      "La lista que se vuelve interminable necesita prioridades, no una exigencia mayor de velocidad.",
      "No conviertas la organización del trabajo en una forma de evitar el trabajo.",
      "Dedica un momento a decidir qué tarea merece ser hecha completa hoy.",
      "Piensa en términos de entregables: qué quedará distinto cuando termines.",
      "Una cosa acabada puede traer más calma que muchas cosas apenas empezadas.",
      "Haz que la tarea importante tenga un comienzo fácil de identificar.",
      "Si una decisión se repite, crea una regla sencilla para no reinventarla siempre.",
      "Mantener una sola ventana abierta puede ser una forma de proteger tu atención.",
      "Un proyecto grande no exige trabajar en todas sus partes el mismo día.",
      "Entrega una versión honesta y usa la respuesta para mejorar la siguiente.",
      "Deja visible el paso que sigue al terminar una sesión para retomarlo sin fricción.",
      "Interrumpe la costumbre de abrir una actividad nueva cuando la actual se pone difícil.",
      "Una tarea dividida en resultados pequeños deja de parecer una masa imposible.",
      "Trabaja en el bloque que reservaste y evalúa el resultado al final, no a cada minuto.",
      "No todas las mejoras merecen detener el avance de un proyecto.",
      "Cuando haces una pausa para pensar, incluye una decisión que puedas poner en práctica.",
      "Tu atención tiene valor incluso cuando todavía no la puedes convertir en dinero.",
      "Probar algo pequeño puede resolver dudas que los planes extensos no despejan.",
      "La ejecución convierte una intención private en algo que puedes revisar y mejorar."
    ]
  ],
  [
    "perspectiva",
    [
      "Un buen año también contiene días imperfectos de los que resulta posible recuperarse.",
      "Agradece el avance que ocurrió sin esperar que todo sea fácil.",
      "Lo que hoy parece un retraso puede darte la oportunidad de corregir el rumbo.",
      "Una meta alcanzada merece tiempo para ser disfrutada antes de elegir otra.",
      "No olvides las razones personales que estaban detrás de tus objetivos profesionales.",
      "Puedes construir una vida ambiciosa y reconocer al mismo tiempo lo que ya tienes.",
      "La tranquilidad no se gana al completar toda la lista; también se puede practicar en medio de ella.",
      "Recuerda las dificultades que antes parecían enormes y que ya aprendiste a resolver.",
      "Tus objetivos organizan el futuro, pero la experiencia de vivir ocurre en el presente.",
      "Una tarde libre elegida con conciencia no destruye meses de disciplina.",
      "Sé exigente con los compromisos que te importan y comprensivo con tus procesos de aprendizaje.",
      "La gratitud no elimina la necesidad de cambiar aquello que puedes mejorar.",
      "Lo nuevo que estás aprendiendo no borra lo valioso que llevabas contigo.",
      "Busca una forma de vivir que te permita admirar tanto el camino como el destino.",
      "Cuando un plan cambie, conserva aquello que te enseñó haberlo construido.",
      "No necesitas tener una respuesta para cada incertidumbre del próximo año.",
      "Celebra los logros propios sin olvidar a las personas que acompañaron el proceso.",
      "Si algo te preocupa, separa lo que puedes preparar de lo que necesitas aceptar.",
      "Tus sueños pueden cambiar porque tú también estás creciendo y aprendiendo.",
      "Dale espacio al presente mientras construyes el futuro que quieres recordar."
    ]
  ]
];
export const DAILY_QUOTES = groups[0][1].flatMap((_, i) =>
  groups.map(([theme, lines]) => ({ theme, quote: lines[i] }))
);
const DAY = 86400000;
export function dailyQuote(iso) {
  // Día civil de Bogotá, recibido de todayISO(). El conteo continuo evita repetir
  // en cambios de mes/año, y no depende del almacenamiento de un dispositivo.
  const day = Math.floor(Date.parse(iso + 'T00:00:00Z') / DAY);
  const i = Number.isFinite(day) ? ((day % DAILY_QUOTES.length) + DAILY_QUOTES.length) % DAILY_QUOTES.length : 0;
  return DAILY_QUOTES[i];
}
