/* ============================================================
   Diagnóstico inicial / final (pre-test y post-test)
   Mismo instrumento (fundamentos) en dos momentos:
   - diagnostico.html          → guarda "diagnostico-pre"
   - diagnostico.html?tipo=post → guarda "diagnostico-post"
     y muestra la ganancia frente al pre-test.
   Sirve como evidencia de aprendizaje para la tesis.
   ============================================================ */
(function () {
  const tipo = new URLSearchParams(location.search).get("tipo") === "post"
    ? "diagnostico-post"
    : "diagnostico-pre";
  const esPost = tipo === "diagnostico-post";

  const titulo = document.getElementById("diagTitulo");
  if (titulo) titulo.textContent = esPost ? "Diagnóstico final (post-test)" : "Diagnóstico inicial (pre-test)";

  const form = document.getElementById("quizForm");
  if (!form) return;

  form.addEventListener("submit", async (e) => {
    e.preventDefault();

    const datos = leerRespuestasQuiz(form);
    if (datos.respondidas < datos.totalPreguntas) {
      alert("⚠ Debes responder todas las preguntas.");
      return;
    }

    const nota = calcularNota(datos.correctas, datos.totalPreguntas);

    try {
      await guardarResultadoQuiz(tipo, {
        correctas: datos.correctas,
        total: datos.totalPreguntas,
      });
    } catch (error) {
      console.error(error);
    }

    mostrarResultadoQuiz(nota, 0);

    const resultado = document.getElementById("resultado");
    if (!resultado) return;

    if (!esPost) {
      resultado.innerHTML += `
        <p style="margin-top:10px;color:#0c2d69">
          📌 Pre-test registrado. Al terminar los módulos vuelve a esta
          misma prueba como <strong>post-test</strong>:
          <a href="diagnostico.html?tipo=post"><strong>diagnostico.html?tipo=post</strong></a>
        </p>`;
      return;
    }

    // Post-test: comparar contra el pre-test guardado
    try {
      const user = firebase.auth().currentUser;
      if (user && window.db) {
        const snap = await window.db
          .collection("usuarios").doc(user.uid)
          .collection("evaluaciones").doc("diagnostico-pre").get();
        if (snap.exists) {
          const pre = snap.data().nota;
          const ganancia = nota - pre;
          resultado.innerHTML += `
            <p style="margin-top:10px;color:#0c2d69">
              📈 <strong>Ganancia de aprendizaje:</strong> ${pre} → ${nota}
              (${ganancia >= 0 ? "+" : ""}${ganancia} puntos).
              Esta comparación es tu evidencia de progreso para el docente.
            </p>`;
        }
      }
    } catch (error) {
      console.warn("Sin pre-test previo para comparar:", error.message);
    }
  });
})();
