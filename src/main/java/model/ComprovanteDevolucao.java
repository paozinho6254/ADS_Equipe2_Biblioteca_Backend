package model;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * Representa os dados consolidados do comprovante de devolução (UC13 / RN10).
 */
public class ComprovanteDevolucao {

    private String codigoBarras;
    private String tituloLivro;
    private String nomeAluno;
    private LocalDate dataDevolucao;
    private int diasAtraso;
    private BigDecimal valorMulta;

    public ComprovanteDevolucao() {
    }

    public ComprovanteDevolucao(String codigoBarras, String tituloLivro, String nomeAluno,
                                LocalDate dataDevolucao, int diasAtraso, BigDecimal valorMulta) {
        this.codigoBarras = codigoBarras;
        this.tituloLivro = tituloLivro;
        this.nomeAluno = nomeAluno;
        this.dataDevolucao = dataDevolucao;
        this.diasAtraso = diasAtraso;
        this.valorMulta = valorMulta != null ? valorMulta : BigDecimal.ZERO;
    }

    public String getCodigoBarras() {
        return codigoBarras;
    }

    public void setCodigoBarras(String codigoBarras) {
        this.codigoBarras = codigoBarras;
    }

    public String getTituloLivro() {
        return tituloLivro;
    }

    public void setTituloLivro(String tituloLivro) {
        this.tituloLivro = tituloLivro;
    }

    public String getNomeAluno() {
        return nomeAluno;
    }

    public void setNomeAluno(String nomeAluno) {
        this.nomeAluno = nomeAluno;
    }

    public LocalDate getDataDevolucao() {
        return dataDevolucao;
    }

    public void setDataDevolucao(LocalDate dataDevolucao) {
        this.dataDevolucao = dataDevolucao;
    }

    public int getDiasAtraso() {
        return diasAtraso;
    }

    public void setDiasAtraso(int diasAtraso) {
        this.diasAtraso = diasAtraso;
    }

    public BigDecimal getValorMulta() {
        return valorMulta;
    }

    public void setValorMulta(BigDecimal valorMulta) {
        this.valorMulta = valorMulta;
    }
}
