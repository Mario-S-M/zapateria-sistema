import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:zapateria_flutter/components/neo_style.dart';
import 'package:zapateria_flutter/models/chat_models.dart';
import 'package:zapateria_flutter/services/chats_en_vivo.dart';
import 'package:zapateria_flutter/utils/error_utils.dart';

/// Chats de WhatsApp en tiempo real: se ve lo que escribe el cliente, lo que contesta el bot
/// y cualquier operador puede tomar la conversación y contestar con su nombre.
class ChatsScreen extends StatefulWidget {
  /// Solo para pruebas.
  final ChatsEnVivo? vivo;

  const ChatsScreen({super.key, this.vivo});

  @override
  State<ChatsScreen> createState() => _ChatsScreenState();
}

class _ChatsScreenState extends State<ChatsScreen> {
  late final ChatsEnVivo _vivo = widget.vivo ?? ChatsEnVivo();
  String? _seleccionado;

  @override
  void initState() {
    super.initState();
    if (widget.vivo == null) _vivo.iniciar();
  }

  @override
  void dispose() {
    if (widget.vivo == null) _vivo.dispose();
    super.dispose();
  }

  void _abrir(String id, bool ancha) {
    if (ancha) {
      setState(() => _seleccionado = id);
      return;
    }
    Navigator.of(context).push(MaterialPageRoute<void>(
      builder: (_) => Scaffold(
        appBar: AppBar(title: _TituloChat(vivo: _vivo, id: id)),
        body: PanelChat(vivo: _vivo, id: id),
      ),
    ));
  }

  @override
  Widget build(BuildContext context) {
    final t = NeoTheme.of(context);
    return Scaffold(
      backgroundColor: t.bg,
      appBar: AppBar(
        title: const Text('Chats de WhatsApp'),
        actions: [
          ListenableBuilder(
            listenable: _vivo,
            builder: (_, __) => Padding(
              padding: const EdgeInsets.only(right: 16),
              child: Center(child: _EstadoEnVivo(conectado: _vivo.conectado)),
            ),
          ),
        ],
      ),
      body: ListenableBuilder(
        listenable: _vivo,
        builder: (context, _) {
          final ancha = MediaQuery.of(context).size.width >= 800;
          final lista = _ListaChats(
            vivo: _vivo,
            seleccionado: ancha ? _seleccionado : null,
            alElegir: (id) => _abrir(id, ancha),
          );
          if (!ancha) return lista;
          return Row(
            children: [
              SizedBox(width: 340, child: lista),
              VerticalDivider(width: 1, color: t.border),
              Expanded(
                child: _seleccionado == null
                    ? Center(child: Text('Elige un chat para verlo', style: TextStyle(color: t.muted)))
                    : Column(
                        children: [
                          Container(
                            color: t.paper,
                            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
                            child: Row(children: [Expanded(child: _TituloChat(vivo: _vivo, id: _seleccionado!))]),
                          ),
                          Divider(height: 1, color: t.border),
                          Expanded(child: PanelChat(key: ValueKey(_seleccionado), vivo: _vivo, id: _seleccionado!)),
                        ],
                      ),
              ),
            ],
          );
        },
      ),
    );
  }
}

/// «En vivo» (verde) o «Reconectando…» (ámbar).
class _EstadoEnVivo extends StatelessWidget {
  final bool conectado;
  const _EstadoEnVivo({required this.conectado});

  @override
  Widget build(BuildContext context) {
    final color = conectado ? const Color(0xFF1E9E5A) : const Color(0xFFE0A100);
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(width: 10, height: 10, decoration: BoxDecoration(color: color, shape: BoxShape.circle)),
        const SizedBox(width: 6),
        Text(conectado ? 'En vivo' : 'Reconectando…', style: TextStyle(color: color, fontWeight: FontWeight.w600, fontSize: 13)),
      ],
    );
  }
}

class _ListaChats extends StatelessWidget {
  final ChatsEnVivo vivo;
  final String? seleccionado;
  final ValueChanged<String> alElegir;

  const _ListaChats({required this.vivo, required this.seleccionado, required this.alElegir});

  @override
  Widget build(BuildContext context) {
    final t = NeoTheme.of(context);
    if (vivo.cargando) return const Center(child: CircularProgressIndicator());
    if (vivo.conversaciones.isEmpty) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Text(
            vivo.error ?? 'Todavía no hay chats. Cuando un cliente escriba por WhatsApp aparecerá aquí al instante.',
            textAlign: TextAlign.center,
            style: TextStyle(color: t.muted),
          ),
        ),
      );
    }
    return ListView.separated(
      itemCount: vivo.conversaciones.length,
      separatorBuilder: (_, __) => Divider(height: 1, color: t.border),
      itemBuilder: (_, i) {
        final c = vivo.conversaciones[i];
        final escribiendo = vivo.botEscribiendo(c.id);
        return ListTile(
          key: ValueKey('chat-${c.id}'),
          selected: c.id == seleccionado,
          selectedTileColor: t.accentSoft,
          leading: CircleAvatar(
            backgroundColor: t.accentSoft,
            foregroundColor: t.accent,
            child: Text(c.titulo.characters.first.toUpperCase()),
          ),
          title: Text(c.titulo, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontWeight: c.noLeidos > 0 ? FontWeight.w700 : FontWeight.w500)),
          subtitle: escribiendo
              ? Text('🤖 El bot está escribiendo…', style: TextStyle(color: t.accent, fontStyle: FontStyle.italic))
              : Text(
                  '${c.conOperador ? '👤 ${c.operador ?? 'Operador'} · ' : ''}${c.ultimoTexto ?? ''}',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(color: t.muted),
                ),
          trailing: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              Text(horaCorta(c.ultimoMensajeEn), style: TextStyle(fontSize: 12, color: t.muted)),
              if (c.noLeidos > 0) ...[
                const SizedBox(height: 4),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                  decoration: BoxDecoration(color: t.accent, borderRadius: BorderRadius.circular(10)),
                  child: Text('${c.noLeidos}', style: TextStyle(color: t.onAccent, fontSize: 12, fontWeight: FontWeight.w700)),
                ),
              ],
            ],
          ),
          onTap: () => alElegir(c.id),
        );
      },
    );
  }
}

/// Nombre del cliente y quién lo atiende (bot u operador, con su nombre).
class _TituloChat extends StatelessWidget {
  final ChatsEnVivo vivo;
  final String id;
  const _TituloChat({required this.vivo, required this.id});

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: vivo,
      builder: (_, __) {
        final c = vivo.conversacion(id);
        if (c == null) return const Text('Chat');
        final t = NeoTheme.of(context);
        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(c.titulo, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700)),
            Text(
              c.conOperador ? '👤 Atiende: ${c.operador ?? 'Operador'}' : '🤖 Contesta el bot · ${telefonoLegible(c.telefono)}',
              style: TextStyle(fontSize: 12, color: t.muted, fontWeight: FontWeight.w400),
            ),
          ],
        );
      },
    );
  }
}

/// Mensajes de una conversación, «bot escribiendo…» y la caja para contestar como operador.
class PanelChat extends StatefulWidget {
  final ChatsEnVivo vivo;
  final String id;

  const PanelChat({super.key, required this.vivo, required this.id});

  @override
  State<PanelChat> createState() => _PanelChatState();
}

class _PanelChatState extends State<PanelChat> {
  final _texto = TextEditingController();
  final _scroll = ScrollController();
  int _vistos = 0;
  bool _enviando = false;

  @override
  void initState() {
    super.initState();
    widget.vivo.addListener(_alCambiar);
    widget.vivo.abrir(widget.id);
  }

  @override
  void dispose() {
    widget.vivo.removeListener(_alCambiar);
    _texto.dispose();
    _scroll.dispose();
    super.dispose();
  }

  void _alCambiar() {
    final mensajes = widget.vivo.mensajesDe(widget.id);
    final escribiendo = widget.vivo.botEscribiendo(widget.id);
    if (mensajes.length != _vistos || escribiendo) {
      _vistos = mensajes.length;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (_scroll.hasClients) {
          _scroll.animateTo(_scroll.position.maxScrollExtent, duration: const Duration(milliseconds: 200), curve: Curves.easeOut);
        }
      });
    }
    // Mientras este chat está abierto, lo que llega se marca como leído.
    if ((widget.vivo.conversacion(widget.id)?.noLeidos ?? 0) > 0) {
      widget.vivo.marcarLeido(widget.id);
    }
  }

  Future<void> _enviar() async {
    final texto = _texto.text.trim();
    if (texto.isEmpty || _enviando) return;
    setState(() => _enviando = true);
    try {
      await widget.vivo.enviar(widget.id, texto);
      _texto.clear();
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(friendlyError(e))));
    } finally {
      if (mounted) setState(() => _enviando = false);
    }
  }

  Future<void> _cambiarModo(bool tomar) async {
    try {
      tomar ? await widget.vivo.tomar(widget.id) : await widget.vivo.devolver(widget.id);
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(friendlyError(e))));
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = NeoTheme.of(context);
    return ListenableBuilder(
      listenable: widget.vivo,
      builder: (context, _) {
        final c = widget.vivo.conversacion(widget.id);
        final mensajes = widget.vivo.mensajesDe(widget.id);
        final escribiendo = widget.vivo.botEscribiendo(widget.id);
        final yo = widget.vivo.operador;
        return Column(
          children: [
            if (c != null)
              Padding(
                padding: const EdgeInsets.fromLTRB(12, 8, 12, 4),
                child: Row(
                  children: [
                    Expanded(
                      child: Text(
                        c.conOperador ? 'Un operador atiende este chat: el bot no contesta.' : 'El bot contesta este chat.',
                        style: TextStyle(color: t.muted, fontSize: 12),
                      ),
                    ),
                    c.conOperador
                        ? TextButton.icon(onPressed: () => _cambiarModo(false), icon: const Icon(Icons.smart_toy_outlined, size: 18), label: const Text('Devolver al bot'))
                        : TextButton.icon(onPressed: () => _cambiarModo(true), icon: const Icon(Icons.back_hand_outlined, size: 18), label: const Text('Tomar chat')),
                  ],
                ),
              ),
            Expanded(
              child: ListView.builder(
                controller: _scroll,
                padding: const EdgeInsets.all(12),
                itemCount: mensajes.length + (escribiendo ? 1 : 0),
                itemBuilder: (_, i) {
                  if (i == mensajes.length) return const _BotEscribiendo();
                  return Burbuja(mensaje: mensajes[i], yo: yo, cargarFoto: widget.vivo.fotoDe);
                },
              ),
            ),
            if (c != null && !c.puedeResponder)
              Container(
                width: double.infinity,
                color: t.accentSoft,
                padding: const EdgeInsets.all(12),
                child: Text(
                  'Pasaron más de 24 horas desde el último mensaje del cliente. WhatsApp ya no permite contestar con texto libre.',
                  style: TextStyle(color: t.muted, fontSize: 12),
                ),
              )
            else
              SafeArea(
                top: false,
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(12, 4, 12, 8),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      if (c != null && !c.conOperador)
                        Padding(
                          padding: const EdgeInsets.only(bottom: 4),
                          child: Text('Al enviar tomas el chat y el bot deja de contestar.', style: TextStyle(color: t.muted, fontSize: 11)),
                        ),
                      Row(
                        children: [
                          Expanded(
                            child: TextField(
                              key: const ValueKey('caja-chat'),
                              controller: _texto,
                              minLines: 1,
                              maxLines: 4,
                              maxLength: 1000,
                              textInputAction: TextInputAction.send,
                              onSubmitted: (_) => _enviar(),
                              decoration: InputDecoration(
                                hintText: yo == null ? 'Escribe un mensaje…' : 'Responder como $yo…',
                                counterText: '',
                                border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
                                isDense: true,
                              ),
                            ),
                          ),
                          const SizedBox(width: 8),
                          IconButton.filled(
                            key: const ValueKey('enviar-chat'),
                            onPressed: _enviando ? null : _enviar,
                            icon: _enviando
                                ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2))
                                : const Icon(Icons.send),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
          ],
        );
      },
    );
  }
}

/// Un mensaje: el cliente a la izquierda; el bot y los operadores a la derecha, cada uno con su nombre.
class Burbuja extends StatelessWidget {
  final MensajeChat mensaje;

  /// Nombre de la persona de esta sesión, para marcar «tú».
  final String? yo;

  /// Trae las fotos privadas del cliente (se piden al servidor).
  final Future<Uint8List> Function(String mensajeId)? cargarFoto;

  const Burbuja({super.key, required this.mensaje, this.yo, this.cargarFoto});

  @override
  Widget build(BuildContext context) {
    final t = NeoTheme.of(context);
    final oscuro = Theme.of(context).brightness == Brightness.dark;
    final m = mensaje;
    final propio = !m.esCliente;
    final Color fondo = m.esCliente
        ? t.paper
        : m.esBot
            ? t.accentSoft
            : (oscuro ? const Color(0xFF1F4D3A) : const Color(0xFFDCF8C6));
    final etiqueta = m.esBot
        ? '🤖 Bot'
        : m.esOperador
            ? '👤 ${m.operador ?? 'Operador'}${m.operador != null && m.operador == yo ? ' (tú)' : ''}'
            : null;
    return Align(
      alignment: propio ? Alignment.centerRight : Alignment.centerLeft,
      child: ConstrainedBox(
        constraints: BoxConstraints(maxWidth: MediaQuery.of(context).size.width * 0.75 > 480 ? 480 : MediaQuery.of(context).size.width * 0.75),
        child: Container(
          margin: const EdgeInsets.symmetric(vertical: 3),
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
          decoration: BoxDecoration(
            color: fondo,
            borderRadius: BorderRadius.circular(12),
            border: m.esCliente ? Border.all(color: t.border) : null,
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (etiqueta != null)
                Text(etiqueta, style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: t.accent)),
              if (m.conFoto) FotoChat(mensaje: m, cargarFoto: cargarFoto),
              if (!(m.fotoPrivada && m.texto == '📷 Foto')) SelectableText(m.texto),
              const SizedBox(height: 2),
              Align(
                alignment: Alignment.centerRight,
                child: Text(horaCorta(m.createdAt), style: TextStyle(fontSize: 10, color: t.muted)),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// «El bot está escribiendo…» con los tres puntitos animados, como en WhatsApp.
class _BotEscribiendo extends StatefulWidget {
  const _BotEscribiendo();

  @override
  State<_BotEscribiendo> createState() => _BotEscribiendoState();
}

class _BotEscribiendoState extends State<_BotEscribiendo> with SingleTickerProviderStateMixin {
  late final AnimationController _anim = AnimationController(vsync: this, duration: const Duration(milliseconds: 1200))..repeat();

  @override
  void dispose() {
    _anim.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final t = NeoTheme.of(context);
    return Align(
      key: const ValueKey('bot-escribiendo'),
      alignment: Alignment.centerRight,
      child: Container(
        margin: const EdgeInsets.symmetric(vertical: 3),
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
        decoration: BoxDecoration(color: t.accentSoft, borderRadius: BorderRadius.circular(12)),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text('🤖 El bot está escribiendo', style: TextStyle(fontSize: 12, color: t.muted)),
            const SizedBox(width: 6),
            AnimatedBuilder(
              animation: _anim,
              builder: (_, __) => Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  for (var i = 0; i < 3; i++)
                    Container(
                      width: 6,
                      height: 6,
                      margin: const EdgeInsets.symmetric(horizontal: 1.5),
                      decoration: BoxDecoration(
                        color: t.accent.withValues(alpha: 0.3 + 0.7 * _onda((_anim.value - i * 0.2) % 1.0)),
                        shape: BoxShape.circle,
                      ),
                    ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  /// 0 → 1 → 0 durante un ciclo corto, para que cada punto «salte» en su turno.
  double _onda(double x) {
    final d = (x - 0.2).abs();
    return d < 0.2 ? 1 - d / 0.2 : 0;
  }
}

/// La foto de un mensaje: la del catálogo (pública) o la que mandó el cliente (privada).
/// Al tocarla se abre en grande.
class FotoChat extends StatelessWidget {
  final MensajeChat mensaje;
  final Future<Uint8List> Function(String mensajeId)? cargarFoto;

  const FotoChat({super.key, required this.mensaje, this.cargarFoto});

  @override
  Widget build(BuildContext context) {
    final t = NeoTheme.of(context);
    Widget contenedor(Widget hijo) => Padding(
          padding: const EdgeInsets.only(bottom: 6),
          child: ClipRRect(
            borderRadius: BorderRadius.circular(8),
            child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 260, maxHeight: 260), child: hijo),
          ),
        );
    Widget placeholder([IconData icono = Icons.image_outlined]) => SizedBox(
          width: 160,
          height: 120,
          child: ColoredBox(color: t.border, child: Icon(icono, color: t.muted)),
        );

    final url = mensaje.fotoUrl;
    if (url != null) {
      return GestureDetector(
        key: ValueKey('foto-${mensaje.id}'),
        onTap: () => _abrir(context, Image.network(url)),
        child: contenedor(Image.network(
          url,
          fit: BoxFit.cover,
          loadingBuilder: (_, hijo, avance) => avance == null ? hijo : placeholder(),
          errorBuilder: (_, __, ___) => placeholder(Icons.broken_image_outlined),
        )),
      );
    }
    final cargar = cargarFoto;
    if (cargar == null) return contenedor(placeholder());
    return FutureBuilder<Uint8List>(
      key: ValueKey('foto-${mensaje.id}'),
      future: cargar(mensaje.id),
      builder: (_, snap) {
        if (snap.connectionState != ConnectionState.done) return contenedor(placeholder());
        final bytes = snap.data;
        if (snap.hasError || bytes == null || bytes.isEmpty) return contenedor(placeholder(Icons.broken_image_outlined));
        return GestureDetector(
          onTap: () => _abrir(context, Image.memory(bytes)),
          child: contenedor(Image.memory(bytes, fit: BoxFit.cover)),
        );
      },
    );
  }

  void _abrir(BuildContext context, Widget imagen) {
    showDialog<void>(
      context: context,
      builder: (_) => Dialog(
        backgroundColor: Colors.black,
        insetPadding: const EdgeInsets.all(12),
        child: InteractiveViewer(child: imagen),
      ),
    );
  }
}
