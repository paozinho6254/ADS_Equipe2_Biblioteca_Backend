package service;

import config.TransactionManager;
import dao.ExemplarDAO;
import dao.LivroDAO;
import java.sql.SQLException;
import java.util.List;
import model.Exemplar;
import model.Livro;
import model.enums.StatusExemplar;

/**
 * Serviço responsável pela gestão de catálogo de livros e exemplares físicos
 * (UC2, UC6, UC7 / RN03, RN04).
 */
public class AcervoService {

    private final LivroDAO livroDAO;
    private final ExemplarDAO exemplarDAO;

    public AcervoService() {
        this(new LivroDAO(), new ExemplarDAO());
    }

    public AcervoService(LivroDAO livroDAO, ExemplarDAO exemplarDAO) {
        this.livroDAO = livroDAO;
        this.exemplarDAO = exemplarDAO;
    }

    /**
     * Consulta o catálogo de livros aplicando filtro textual opcional (UC2).
     */
    public List<Livro> consultarCatalogo(String filtro) {
        try {
            return livroDAO.listarTodos(filtro);
        } catch (SQLException e) {
            throw new RuntimeException("Erro ao consultar catálogo de livros.", e);
        }
    }

    /**
     * Cadastra um novo livro garantindo unicidade do ISBN (UC6 / RN03).
     */
    public void cadastrarLivro(Livro livro) {
        if (livro == null) {
            throw new IllegalArgumentException("Dados do livro são obrigatórios.");
        }
        if (isBlank(livro.getTitulo()) || isBlank(livro.getIsbn())
                || isBlank(livro.getAutorPrincipal()) || livro.getAnoPublicacao() <= 0) {
            throw new IllegalArgumentException(
                    "Título, ISBN, autor principal e ano de publicação válido são obrigatórios (RN03).");
        }

        String isbnNormalizado = livro.getIsbn().trim();
        livro.setIsbn(isbnNormalizado);

        try {
            if (livroDAO.buscarPorIsbn(isbnNormalizado) != null) {
                throw new IllegalStateException("Já existe livro cadastrado com o ISBN " + isbnNormalizado + ".");
            }
        } catch (SQLException e) {
            throw new RuntimeException("Erro ao verificar ISBN existente.", e);
        }

        TransactionManager.executarSemRetorno(conn -> livroDAO.inserir(conn, livro));
    }

    /**
     * Cadastra um novo exemplar físico garantindo unicidade do código de barras (UC7 / RN04).
     */
    public void cadastrarExemplar(Exemplar exemplar) {
        if (exemplar == null) {
            throw new IllegalArgumentException("Dados do exemplar são obrigatórios.");
        }
        if (isBlank(exemplar.getCodigoBarras())) {
            throw new IllegalArgumentException("O código de barras do exemplar é obrigatório (RN04).");
        }
        if (exemplar.getLivro() == null || exemplar.getLivro().getId() <= 0) {
            throw new IllegalArgumentException("O exemplar deve estar vinculado a um livro válido.");
        }

        String codigoNormalizado = exemplar.getCodigoBarras().trim();
        exemplar.setCodigoBarras(codigoNormalizado);
        if (exemplar.getStatus() == null) {
            exemplar.alterarStatus(StatusExemplar.DISPONIVEL);
        }

        try {
            if (exemplarDAO.buscarPorCodigoBarras(codigoNormalizado) != null) {
                throw new IllegalStateException(
                        "Já existe exemplar cadastrado com o código de barras " + codigoNormalizado + ".");
            }
        } catch (SQLException e) {
            throw new RuntimeException("Erro ao verificar código de barras existente.", e);
        }

        TransactionManager.executarSemRetorno(conn -> exemplarDAO.inserir(conn, exemplar));
    }

    /**
     * Lista todos os exemplares físicos vinculados a um livro.
     */
    public List<Exemplar> listarExemplaresPorLivro(int livroId) {
        if (livroId <= 0) {
            throw new IllegalArgumentException("Identificador de livro inválido.");
        }
        try {
            return exemplarDAO.listarPorLivro(livroId);
        } catch (SQLException e) {
            throw new RuntimeException("Erro ao listar exemplares do livro.", e);
        }
    }

    /**
     * Busca um exemplar específico pelo código de barras.
     */
    public Exemplar buscarExemplarPorCodigoBarras(String codigoBarras) {
        if (isBlank(codigoBarras)) {
            throw new IllegalArgumentException("Código de barras é obrigatório.");
        }
        try {
            Exemplar exemplar = exemplarDAO.buscarPorCodigoBarras(codigoBarras.trim());
            if (exemplar == null) {
                throw new IllegalArgumentException("Exemplar não encontrado: " + codigoBarras.trim());
            }
            return exemplar;
        } catch (SQLException e) {
            throw new RuntimeException("Erro ao buscar exemplar por código de barras.", e);
        }
    }

    /**
     * Retorna o total de exemplares com status DISPONIVEL agrupado por livroId.
     */
    public java.util.Map<Integer, Integer> contarDisponiveisPorLivro() {
        try {
            return exemplarDAO.contarDisponiveisAgrupadoPorLivro();
        } catch (SQLException e) {
            throw new RuntimeException("Erro ao contabilizar exemplares disponíveis.", e);
        }
    }

    private boolean isBlank(String valor) {
        return valor == null || valor.isBlank();
    }
}
