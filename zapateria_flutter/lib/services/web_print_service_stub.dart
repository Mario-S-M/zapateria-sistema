import 'package:zapateria_flutter/models/ticket_data.dart';

class WebPrintService {
  static Future<void> printTicketWeb(TicketData ticket) async {}

  static void printEtiquetasWeb({
    required String nombre,
    required String modelo,
    required String codigo,
    int copias = 1,
  }) {}
}
