function municipal(name, address, phones, hours, closures, uid, places) {
  return {
    name,
    address,
    phones,
    hours,
    closures,
    places,
    website: `https://www.vitoria-gasteiz.org/wb021/was/contenidoAction.do?idioma=es&uid=${uid}`,
    websiteLabel: "vitoria-gasteiz.org",
  };
}

export function mapsSearchHref(library) {
  const query = `${library.name}, ${library.address}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export function sectionLabel(label, count) {
  if (count === 1) return "Fondos";
  const room = label.match(/\(([^)]+)\)/)?.[1] ?? label.split(" - ").at(-1) ?? label;
  return room.replace(/^./u, (letter) => letter.toLocaleUpperCase("es"));
}

function phone(number, extension, label = "") {
  return { number, extension, label };
}

const NEIGHBORHOOD_HOURS = [
  "De septiembre a junio: lunes, de 17:00 a 20:30. De martes a viernes, de 10:30 a 13:30 y de 17:00 a 20:30. Sábados, de 10:30 a 13:30. Domingos y festivos, cerrada.",
  "Julio: de lunes a viernes, de 10:30 a 14:00. Sábados, domingos y festivos, cerrada.",
  "Agosto: cerrada (abre Ibaiondo).",
];

const SPLIT_HOURS = [
  "De septiembre a junio. Adultos/as: lunes, de 17:00 a 20:30. De martes a viernes, de 10:30 a 13:30 y de 17:00 a 20:30. Sábados, de 10:30 a 13:30. Domingos y festivos, cerrada.",
  "De septiembre a junio. Infantil y juvenil: de lunes a viernes, de 17:00 a 20:30. Sábados, de 10:30 a 13:30. Domingos y festivos, cerrada.",
  "Julio. Adultos/as: de lunes a viernes, de 10:30 a 14:00. Sábados, domingos y festivos, cerrada.",
  "Julio. Infantil y juvenil: de lunes a viernes, de 10:30 a 14:00. Sábados, domingos y festivos, cerrada.",
  "Agosto: cerrada (abre Ibaiondo).",
];

const WINTER_CLOSURES = "1, 5 (a la tarde) y 6 de enero. Del 25 al 29 de marzo. El 28 de abril. El 1 de mayo. El 7 de octubre. El 11 y 12 de octubre. El 1 de noviembre. El 6, 7 y 8 de diciembre. El 24, 25 y 31 de diciembre.";

export const LIBRARY_DIRECTORY = [
  {
    id: "diputacion",
    label: "Diputación Foral de Álava",
    libraries: [
      {
        name: "Casa de Cultura Ignacio Aldecoa",
        address: "Paseo de la Florida, 9. 01005 Vitoria-Gasteiz",
        phones: [phone("945 18 19 44")],
        hours: [
          "Lunes a viernes, de 09:00 a 14:00 y de 16:00 a 20:00.",
          "Sábados, de 09:00 a 13:30.",
        ],
        notice: "En Navidad el horario es especial.",
        places: ["A0040/110", "A0040/111"],
        website: "https://kulturaetxea.araba.eus/es/",
        websiteLabel: "kulturaetxea.araba.eus",
      },
    ],
  },
  {
    id: "municipal",
    label: "Red municipal",
    libraries: [
      municipal(
        "Abetxuko",
        "Plaza de la Cooperativa, 8. 01013 Vitoria-Gasteiz",
        [phone("945 16 26 56", "6733")],
        NEIGHBORHOOD_HOURS,
        `${WINTER_CLOSURES} Del 7 al 13 de junio, por inventario.`,
        "entuo_1_1_3_1",
        ["A0039/042"],
      ),
      {
        ...municipal(
          "Aldabe",
          "C/ Portal de Arriaga, 1-A. 01012 Vitoria-Gasteiz",
          [
            phone("945 16 19 30", "6468", "Adultos/as"),
            phone("945 16 19 30", "6469", "Infantil y juvenil"),
          ],
          [],
          "",
          "entuo_1_7_3_8",
          ["A0039/031", "A0039/039"],
        ),
        notice: "Cerrada desde el 19 de diciembre de 2026 por las obras del centro cívico, hasta nuevo aviso.",
      },
      municipal(
        "Arana",
        "C/ Aragón, 7. 01003 Vitoria-Gasteiz",
        [phone("945 16 17 34", "6407")],
        NEIGHBORHOOD_HOURS,
        `${WINTER_CLOSURES} Del 7 al 13 de junio, por inventario.`,
        "entuo_1_3_2_1",
        ["A0039/033"],
      ),
      municipal(
        "Ariznabarra",
        "C/ Ariznabarra, 19. 01012 Vitoria-Gasteiz",
        [phone("945 16 26 50", "4882")],
        NEIGHBORHOOD_HOURS,
        `${WINTER_CLOSURES} Del 21 al 27 de junio, por inventario.`,
        "entuo_1_10_3_6",
        ["A0039/029"],
      ),
      municipal(
        "Arriaga",
        "C/ Francisco Javier de Landaburu, 9-A. 01010 Vitoria-Gasteiz",
        [
          phone("945 16 17 70", "6705", "Adultos/as"),
          phone("945 16 17 70", "6706", "Infantil y juvenil"),
        ],
        SPLIT_HOURS,
        `${WINTER_CLOSURES} Del 7 al 13 de junio, por inventario.`,
        "entuo_1_5_3_1",
        ["A0039/028", "A0039/038"],
      ),
      municipal(
        "El Pilar",
        "Plaza de la Constitución, 5. 01012 Vitoria-Gasteiz",
        [
          phone("945 16 12 33", "6626 y 6627", "Adultos/as"),
          phone("945 16 12 33", "6628", "Infantil y juvenil"),
        ],
        [
          "De septiembre a junio. Adultos/as: de lunes a domingo, de 09:00 a 13:30 y de 17:00 a 20:30.",
          "De septiembre a junio. Infantil y juvenil: de lunes a viernes, de 17:00 a 20:30. Sábados, domingos y festivos, de 10:30 a 13:30 y de 17:00 a 20:30.",
          "Sala de estudio: de lunes a domingo, de 08:00 a 21:00.",
          "Julio. Adultos/as: de lunes a domingo, de 09:00 a 13:30 y de 17:00 a 20:30.",
          "Julio. Infantil y juvenil: de lunes a domingo, de 10:30 a 13:30 y de 17:00 a 20:30.",
          "Agosto: cerrada (abre Ibaiondo).",
        ],
        "1, 5 (tarde) y 6 de enero. El 1 de mayo. Del 21 al 27 de junio, por inventario. El 25 de julio. El 24, 25 y 31 de diciembre.",
        "entuo_1_11_3_2",
        ["A0039/025", "A0039/037"],
      ),
      municipal(
        "Hegoalde",
        "C/ Alberto Schommer, 10. 01006 Vitoria-Gasteiz",
        [
          phone("945 16 18 80", "6648", "Adultos/as"),
          phone("945 16 18 80", "6649", "Infantil y juvenil"),
        ],
        [
          "De septiembre a junio. Adultos/as: de lunes a domingo, de 09:00 a 13:30 y de 17:00 a 20:30.",
          "De septiembre a junio. Infantil y juvenil: de lunes a viernes, de 17:00 a 20:30. Sábados, domingos y festivos, de 10:30 a 13:30 y de 17:00 a 20:30.",
          "Julio. Adultos/as: de lunes a domingo, de 09:00 a 13:30 y de 17:00 a 20:30.",
          "Julio. Infantil y juvenil: de lunes a domingo, de 10:30 a 13:30 y de 17:00 a 20:30.",
          "Agosto: cerrada (abre Ibaiondo).",
        ],
        "1, 5 (tarde) y 6 de enero. El 1 de mayo. Del 28 de junio al 4 de julio, por inventario. El 25 de julio. El 24, 25 y 31 de diciembre.",
        "entuo_1_8_3_4",
        ["A0039/041", "A0039/046"],
      ),
      municipal(
        "Ibaiondo",
        "C/ Landaberde, 31. 01010 Vitoria-Gasteiz",
        [
          phone("945 16 18 13", "4848", "Adultos/as"),
          phone("945 16 18 13", "4849", "Infantil y juvenil"),
          phone("945 16 18 13", "4856", "Depósito"),
        ],
        [
          "De septiembre a junio. Adultos/as: de lunes a domingo, de 09:00 a 13:30 y de 17:00 a 20:30.",
          "De septiembre a junio. Infantil y juvenil: de lunes a viernes, de 17:00 a 20:30. Sábados, domingos y festivos, de 10:30 a 13:30 y de 17:00 a 20:30.",
          "Sala de estudio: de lunes a domingo, de 08:00 a 21:00.",
          "Julio. Adultos/as: de lunes a domingo, de 09:00 a 13:30 y de 17:00 a 20:30.",
          "Julio. Infantil y juvenil: de lunes a domingo, de 10:30 a 13:30 y de 17:00 a 20:30.",
          "Agosto: abierta todos los días, excepto el 4 por la tarde y el día 5. De 09:00 a 13:30 y de 17:00 a 20:30. Infantil y juvenil, de 10:30 a 13:30 y de 17:00 a 20:30.",
        ],
        "1, 5 (tarde) y 6 de enero. El 1 de mayo. Del 5 al 11 de julio, por inventario. El 25 de julio. El 4 (tarde) y 5 de agosto. El 24, 25 y 31 de diciembre.",
        "u_46f08d1b_127286d1595__7fcb",
        ["A0039/050", "A0039/051"],
      ),
      municipal(
        "Iparralde",
        "Plaza Zuberoa, 1. 01013 Vitoria-Gasteiz",
        [
          phone("945 16 17 50", "4668", "Adultos/as"),
          phone("945 16 17 50", "4672", "Infantil y juvenil"),
        ],
        SPLIT_HOURS,
        `${WINTER_CLOSURES} Del 28 de junio al 4 de julio, por inventario.`,
        "entuo_1_9_3_5",
        ["A0039/026", "A0039/030"],
      ),
      municipal(
        "Judimendi",
        "Avenida de Judimendi, 26. 01003 Vitoria-Gasteiz",
        [
          phone("945 16 17 40", "6436", "Adultos/as"),
          phone("945 16 17 40", "6437", "Infantil y juvenil"),
        ],
        SPLIT_HOURS,
        `${WINTER_CLOSURES} Del 28 de junio al 4 de julio, por inventario.`,
        "entuo_1_2_3_1",
        ["A0039/027", "A0039/032"],
      ),
      municipal(
        "Lakua",
        "C/ Senda de los Echanove, 2. 01010 Vitoria-Gasteiz",
        [
          phone("945 16 26 30", "4822", "Adultos/as"),
          phone("945 16 26 30", "4823", "Infantil y juvenil"),
        ],
        SPLIT_HOURS,
        `${WINTER_CLOSURES} Del 7 al 13 de junio, por inventario.`,
        "entuo_1_6_3_1",
        ["A0039/035", "A0039/036"],
      ),
      municipal(
        "Salburua",
        "Avda. Bratislava, 2. 01003 Vitoria-Gasteiz",
        [
          phone("945 16 16 37", "4915", "Adultos/as"),
          phone("945 16 16 37", "4916", "Infantil y juvenil"),
        ],
        [
          "De septiembre a junio. Adultos/as: de lunes a domingo, de 09:00 a 13:30 y de 17:00 a 20:30.",
          "De septiembre a junio. Infantil y juvenil: de lunes a viernes, de 17:00 a 20:30. Sábados, domingos y festivos, de 10:30 a 13:30 y de 17:00 a 20:30.",
          "Sala de estudio: de lunes a domingo, de 08:00 a 21:00.",
          "Julio. Adultos/as: de lunes a domingo, de 09:00 a 13:30 y de 17:00 a 20:30.",
          "Julio. Infantil y juvenil: de lunes a domingo, de 10:30 a 13:30 y de 17:00 a 20:30.",
          "Agosto: cerrada (abre Ibaiondo).",
        ],
        "1, 5 (tarde) y 6 de enero. El 1 de mayo. Del 5 al 11 de julio, por inventario. El 25 de julio. El 24, 25 y 31 de diciembre.",
        "u_45d9b991_14ff95836ee__7f47",
        ["A0039/052", "A0039/053"],
      ),
      municipal(
        "Zabalgana",
        "C/ Juan Gris, 2. 01010 Vitoria-Gasteiz",
        [
          phone("945 16 16 30", "4943", "Adultos/as"),
          phone("945 16 16 30", "4944", "Infantil y juvenil"),
          phone("945 16 16 30", "4945", "Depósito"),
        ],
        [
          "De septiembre a junio. Adultos/as: de lunes a domingo, de 09:00 a 13:30 y de 17:00 a 20:30.",
          "De septiembre a junio. Infantil y juvenil: de lunes a viernes, de 17:00 a 20:30. Sábados, domingos y festivos, de 10:30 a 13:30 y de 17:00 a 20:30.",
          "Sala de estudio: de lunes a domingo, de 08:00 a 21:00.",
          "Julio. Adultos/as: de lunes a domingo, de 09:00 a 13:30 y de 17:00 a 20:30.",
          "Julio. Infantil y juvenil: de lunes a domingo, de 10:30 a 13:30 y de 17:00 a 20:30.",
          "Agosto: cerrada (abre Ibaiondo).",
        ],
        "1, 5 (tarde) y 6 de enero. El 1 de mayo. Del 28 de junio al 4 de julio, por inventario. El 25 de julio. El 24, 25 y 31 de diciembre.",
        "u_20aaedde_15e7982bed1__7fae",
        ["A0039/058", "A0039/059"],
      ),
    ],
  },
];
