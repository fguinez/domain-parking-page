// Plantilla pública. Copia a config.js y completa con tus datos reales:
//   cp config.example.js config.js
// config.js está en .gitignore, así que tus datos personales nunca se suben al repo.
// Los campos opcionales se pueden dejar vacíos o borrar: los textos se arman sin huecos.
window.LANDING_CONFIG = {
  contactEmail: "tu-correo@ejemplo.com",
  web3formsKey: "YOUR_ACCESS_KEY", // Access Key de https://web3forms.com (gratis, sin cuenta)

  ownerName: "",          // opcional: tu nombre, en primera persona ("Soy Ana..."); vacío = anónimo
  replyBusinessDays: 0,   // opcional: prometer respuesta en N días hábiles; 0 o vacío = sin plazo
  ownerTimeZone: "America/Santiago", // zona horaria para contar ese plazo (no se muestra)

  // Opcional: otros dominios tuyos en venta, separados por comas ("ejemplo.cl, ñandú.example").
  // Vacío = la página no muestra esa sección. Cada dominio que pongas aquí queda público en todas tus páginas.
  otherDomains: "",

  // Solo para el template "letter":
  letterDate: "",         // fecha de la carta, YYYY-MM-DD; vacío = sin fecha
  signatureUrl: "",       // URL de un escaneo de tu firma (tinta oscura sobre blanco)

  // Solo para el template "steps":
  minOffer: 0             // oferta mínima en US$; 0 = sin mínimo publicado
};
