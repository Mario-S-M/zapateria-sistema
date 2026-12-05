# Bot de grupos (Mac)

Prepara anuncios en los grupos de Facebook cargados en la app. **No publica**: abre el
grupo, escribe el anuncio y espera a que una persona pulse «Publicar».

## Uso
1. Doble clic en `Iniciar bot de grupos.command` (o `npm install && npm start`).
2. La primera vez, en la ventana que abre: inicia sesión en la app y en Facebook, y
   cambia al perfil de la zapatería. La sesión se guarda en `~/.zapateria-bot`.
3. Cuando suene el aviso, revisa y pulsa «Publicar», o cierra el cuadro para saltarlo.

## Ritmo
Una hora entre anuncios, máximo 4 al día, de 9:00 a 21:00. No repite un calzado en
24 horas ni en el mismo grupo. Lo publicado queda marcado en la app.

## Riesgo
Facebook no permite automatizar su sitio sin permiso: aunque publique una persona, usar
el bot puede traer restricciones.
