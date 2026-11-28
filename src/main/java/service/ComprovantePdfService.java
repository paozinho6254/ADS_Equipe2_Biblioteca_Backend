package service;

import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.text.NumberFormat;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import model.ComprovanteDevolucao;
import model.Emprestimo;
import model.Multa;

/**
 * Serviço responsável pela montagem dos dados e geração do PDF do comprovante de devolução
 * (UC10 / UC13 / RN10).
 */
public class ComprovantePdfService {

    private static final DateTimeFormatter DATA_BR = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final Locale PT_BR = Locale.forLanguageTag("pt-BR");

    /**
     * Monta o objeto {@link ComprovanteDevolucao} a partir do empréstimo devolvido e eventual multa.
     */
    public ComprovanteDevolucao gerarComprovanteDados(Emprestimo emprestimo, Multa multa) {
        if (emprestimo == null) {
            throw new IllegalArgumentException("Empréstimo é obrigatório para gerar o comprovante.");
        }

        String codigoBarras = emprestimo.getExemplar() != null
                ? emprestimo.getExemplar().getCodigoBarras()
                : "";
        String tituloLivro = (emprestimo.getExemplar() != null && emprestimo.getExemplar().getLivro() != null)
                ? emprestimo.getExemplar().getLivro().getTitulo()
                : "";
        String nomeAluno = emprestimo.getAluno() != null ? emprestimo.getAluno().getNome() : "";
        int diasAtraso = emprestimo.calcularDiasAtraso(emprestimo.getDataDevolucao());
        BigDecimal valorMulta = multa != null && multa.getValor() != null
                ? multa.getValor()
                : BigDecimal.ZERO;

        return new ComprovanteDevolucao(
                codigoBarras,
                tituloLivro,
                nomeAluno,
                emprestimo.getDataDevolucao(),
                diasAtraso,
                valorMulta);
    }

    /**
     * Gera um documento PDF 1.4 válido em memória contendo o comprovante de devolução.
     */
    public byte[] gerarPdfBytes(ComprovanteDevolucao comprovante) {
        if (comprovante == null) {
            throw new IllegalArgumentException("Dados do comprovante são obrigatórios.");
        }

        NumberFormat moeda = NumberFormat.getCurrencyInstance(PT_BR);
        String dataTexto = comprovante.getDataDevolucao() != null
                ? comprovante.getDataDevolucao().format(DATA_BR)
                : "-";
        BigDecimal valorMulta = comprovante.getValorMulta() != null
                ? comprovante.getValorMulta()
                : BigDecimal.ZERO;

        StringBuilder stream = new StringBuilder();
        stream.append("BT\n");
        stream.append("/F2 18 Tf\n50 780 Td\n(").append(escaparPdf("UniBiblio - Comprovante de Devolução")).append(") Tj\n");
        stream.append("/F1 11 Tf\n0 -24 Td\n(").append(escaparPdf("Sistema de Gestão de Biblioteca Universitária")).append(") Tj\n");
        stream.append("0 -18 Td\n(--------------------------------------------------------------------------) Tj\n");
        stream.append("/F2 12 Tf\n0 -28 Td\n(").append(escaparPdf("Dados da Devolução")).append(") Tj\n");
        stream.append("/F1 11 Tf\n");
        stream.append("0 -22 Td\n(").append(escaparPdf("Aluno: " + seguro(comprovante.getNomeAluno()))).append(") Tj\n");
        stream.append("0 -18 Td\n(").append(escaparPdf("Livro: " + seguro(comprovante.getTituloLivro()))).append(") Tj\n");
        stream.append("0 -18 Td\n(").append(escaparPdf("Código de barras: " + seguro(comprovante.getCodigoBarras()))).append(") Tj\n");
        stream.append("0 -18 Td\n(").append(escaparPdf("Data efetiva da devolução: " + dataTexto)).append(") Tj\n");
        stream.append("0 -18 Td\n(").append(escaparPdf("Dias de atraso: " + comprovante.getDiasAtraso())).append(") Tj\n");
        stream.append("0 -18 Td\n(").append(escaparPdf("Valor da multa: " + moeda.format(valorMulta))).append(") Tj\n");
        stream.append("0 -28 Td\n(--------------------------------------------------------------------------) Tj\n");
        stream.append("/F1 10 Tf\n0 -20 Td\n(").append(escaparPdf("Documento emitido automaticamente pelo sistema UniBiblio (UC13 / RN10).")).append(") Tj\n");
        stream.append("ET\n");

        byte[] streamBytes = stream.toString().getBytes(StandardCharsets.ISO_8859_1);

        List<byte[]> objetos = new ArrayList<>();
        objetos.add("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n".getBytes(StandardCharsets.US_ASCII));
        objetos.add("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n".getBytes(StandardCharsets.US_ASCII));
        objetos.add(("3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] "
                + "/Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n")
                .getBytes(StandardCharsets.US_ASCII));
        objetos.add("4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n"
                .getBytes(StandardCharsets.US_ASCII));
        objetos.add("5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n"
                .getBytes(StandardCharsets.US_ASCII));

        ByteArrayOutputStream obj6 = new ByteArrayOutputStream();
        obj6.writeBytes(("6 0 obj\n<< /Length " + streamBytes.length + " >>\nstream\n")
                .getBytes(StandardCharsets.US_ASCII));
        obj6.writeBytes(streamBytes);
        obj6.writeBytes("endstream\nendobj\n".getBytes(StandardCharsets.US_ASCII));
        objetos.add(obj6.toByteArray());

        ByteArrayOutputStream pdf = new ByteArrayOutputStream();
        pdf.writeBytes("%PDF-1.4\n".getBytes(StandardCharsets.US_ASCII));

        List<Integer> offsets = new ArrayList<>();
        for (byte[] obj : objetos) {
            offsets.add(pdf.size());
            pdf.writeBytes(obj);
        }

        int xrefOffset = pdf.size();
        StringBuilder xref = new StringBuilder();
        xref.append("xref\n0 ").append(objetos.size() + 1).append('\n');
        xref.append("0000000000 65535 f \n");
        for (int offset : offsets) {
            xref.append(String.format(Locale.ROOT, "%010d 00000 n \n", offset));
        }
        xref.append("trailer\n<< /Size ").append(objetos.size() + 1).append(" /Root 1 0 R >>\n");
        xref.append("startxref\n").append(xrefOffset).append("\n%%EOF\n");
        pdf.writeBytes(xref.toString().getBytes(StandardCharsets.US_ASCII));

        return pdf.toByteArray();
    }

    private String escaparPdf(String texto) {
        return texto
                .replace("\\", "\\\\")
                .replace("(", "\\(")
                .replace(")", "\\)");
    }

    private String seguro(String valor) {
        return valor != null ? valor : "";
    }
}

