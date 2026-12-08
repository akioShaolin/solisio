"use strict";

// A string decimal evita perder um bit ao somar graus, minutos e segundos em etapas.
// O arredondamento para Number ocorre só ao formar a coordenada de busca.
function magnitudeFromDms(degrees, minutes, seconds) {
  const [whole, fraction = ""] = seconds.split(".");
  let remainder = minutes * 60 + Number(whole);
  let decimal = "";
  for (const digit of fraction + "0".repeat(24)) {
    remainder = remainder * 10 + Number(digit);
    decimal += Math.floor(remainder / 3600);
    remainder %= 3600;
  }
  return Number(degrees + "." + decimal);
}

function parseCoordinate(input, axis, format) {
  const latitude = axis === "lat";
  const field = latitude ? "latitude" : "longitude";
  const limit = latitude ? 90 : 180;
  const rangeMessage = "Informe uma " + field + " entre −" + limit + "° e +" + limit + "°.";
  const text = input.trim().replace(/\u2212/g, "-").replace(/,/g, ".");
  if (!text) throw new Error("Informe a " + field + ".");

  if (format === "decimal") {
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) {
      throw new Error("Use graus decimais, com ponto ou vírgula.");
    }
    const [whole, fraction = ""] = text.replace(/^[+-]/, "").split(".");
    if (Number(whole) > limit || (Number(whole) === limit && /[1-9]/.test(fraction))) {
      throw new Error(rangeMessage);
    }
    return Number(text);
  }

  // Aceita símbolos tipográficos, aspas do teclado e componentes separados por espaços.
  const dms = /^([+-]?)(\d+)(?:\s*[°º]\s*|\s+)([+-]?\d+)(?:\s*['′’]\s*|\s+)([+-]?(?:\d+(?:\.\d*)?|\.\d+))\s*(?:["″”]|'{2})?\s*([a-z]?)$/i;
  const parts = text.match(dms);
  if (!parts) {
    throw new Error("Informe graus e minutos inteiros e segundos, por exemplo " +
      (latitude ? "11°25′48″ S." : "61°26′24″ O."));
  }
  const [, sign, degrees, rawMinutes, rawSeconds, letter] = parts;
  const minutes = Number(rawMinutes);
  if (minutes < 0 || minutes >= 60) throw new Error("Os minutos devem estar entre 0 e 59.");
  const seconds = rawSeconds.replace(/^\+/, "");
  if (seconds.startsWith("-") || Number(seconds.split(".")[0]) >= 60) {
    throw new Error("Os segundos devem ser maiores ou iguais a zero e menores que 60.");
  }
  const hemisphere = letter.toUpperCase();
  if (hemisphere && !(latitude ? "NS" : "LOEW").includes(hemisphere)) {
    throw new Error(latitude ? "Use N ou S na latitude." : "Use L, O, E ou W na longitude.");
  }
  const negativeHemisphere = ["S", "O", "W"].includes(hemisphere);
  if (sign && hemisphere && (sign === "-") !== negativeHemisphere) {
    throw new Error("O sinal dos graus é incompatível com o hemisfério informado.");
  }
  if (Number(degrees) > limit) throw new Error(rangeMessage);
  if (Number(degrees) === limit && (minutes || /[1-9]/.test(seconds))) {
    throw new Error("A " + limit + "°, os minutos e os segundos devem ser zero.");
  }
  const magnitude = magnitudeFromDms(degrees, minutes, seconds);
  return sign === "-" || negativeHemisphere ? -magnitude : magnitude;
}

function formatCoordinate(value, axis, format) {
  const negative = value < 0 || Object.is(value, -0);
  let decimal = String(Math.abs(value));
  if (decimal.includes("e-")) {
    const [digits, exponent] = decimal.split("e-");
    decimal = "0." + "0".repeat(Number(exponent) - 1) + digits.replace(".", "");
  }
  if (format === "decimal") return (negative ? "-" : "") + decimal.replace(".", ",");

  // Usa os dígitos decimais originais para não exibir resíduos como 59,99999999999″.
  const [degrees, fraction = ""] = decimal.split(".");
  const scale = 10n ** BigInt(fraction.length);
  const scaledSeconds = BigInt(fraction || "0") * 3600n;
  const wholeSeconds = scaledSeconds / scale;
  const minutes = String(wholeSeconds / 60n).padStart(2, "0");
  let seconds = String(wholeSeconds % 60n).padStart(2, "0");
  const subsecond = String(scaledSeconds % scale).padStart(fraction.length, "0").replace(/0+$/, "");
  if (subsecond) seconds += "," + subsecond;
  const hemisphere = axis === "lat" ? (negative ? "S" : "N") : (negative ? "O" : "L");
  return degrees + "°" + minutes + "′" + seconds + "″ " + hemisphere;
}
