package config;

import com.mysql.cj.jdbc.MysqlDataSource;
import java.io.IOException;
import java.io.InputStream;
import java.sql.Connection;
import java.sql.SQLException;
import java.util.Locale;
import java.util.Properties;
import javax.sql.DataSource;

/**
 * Fábrica centralizada de conexões JDBC baseada em DataSource.
 */
public final class ConnectionFactory {

    private static volatile DataSource dataSource;

    private ConnectionFactory() {
    }

    /**
     * Retorna o {@link DataSource} configurado para a aplicação.
     */
    public static DataSource getDataSource() {
        if (dataSource == null) {
            synchronized (ConnectionFactory.class) {
                if (dataSource == null) {
                    dataSource = criarDataSource();
                }
            }
        }
        return dataSource;
    }

    /**
     * Permite injetar um {@link DataSource} customizado (ex.: em testes).
     */
    public static void setDataSource(DataSource customDataSource) {
        synchronized (ConnectionFactory.class) {
            dataSource = customDataSource;
        }
    }

    /**
     * Obtém uma nova conexão JDBC a partir do {@link DataSource}.
     */
    public static Connection getConnection() throws SQLException {
        return getDataSource().getConnection();
    }

    private static DataSource criarDataSource() {
        Properties props = carregarProperties();

        // Em produção (Render/Docker), variáveis de ambiente têm precedência sobre db.properties.
        String url = primeiroNaoVazio(
                System.getenv("DB_URL"),
                props.getProperty("db.url"),
                props.getProperty("url"));
        String user = primeiroNaoVazio(
                System.getenv("DB_USER"),
                props.getProperty("db.user"),
                props.getProperty("user"));
        String password = primeiroNaoNull(
                System.getenv("DB_PASSWORD"),
                props.getProperty("db.password"),
                props.getProperty("password"));

        if (url.isBlank()) {
            throw new RuntimeException(
                    "Configuração de banco ausente: defina a variável de ambiente DB_URL ou db.url em db.properties.");
        }
        if (user.isBlank()) {
            throw new RuntimeException(
                    "Configuração de banco ausente: defina a variável de ambiente DB_USER ou db.user em db.properties.");
        }

        url = normalizarJdbcUrl(url);

        MysqlDataSource mysqlDs = new MysqlDataSource();
        mysqlDs.setURL(url);
        mysqlDs.setUser(user);
        mysqlDs.setPassword(password);

        try {
            String urlLower = url.toLowerCase(Locale.ROOT);
            if (!urlLower.contains("sslmode=") && !urlLower.contains("usessl=")
                    && (!isLocalHost(urlLower) || urlLower.contains(":4000"))) {
                mysqlDs.setSslMode("REQUIRED");
            }
            if (!urlLower.contains("servertimezone=")) {
                mysqlDs.setServerTimezone("UTC");
            }
            if (!urlLower.contains("connecttimeout=")) {
                mysqlDs.setConnectTimeout(10000);
            }
            if (!urlLower.contains("sockettimeout=")) {
                mysqlDs.setSocketTimeout(15000);
            }
        } catch (SQLException e) {
            throw new RuntimeException("Falha ao aplicar propriedades de conexão JDBC.", e);
        }

        return mysqlDs;
    }

    private static String normalizarJdbcUrl(String rawUrl) {
        String trimmed = removerAspas(rawUrl.trim());
        if (trimmed.startsWith("mysql://")) {
            trimmed = "jdbc:" + trimmed;
        }
        // Remove colchetes acidentais ao redor de host DNS (ex.: jdbc:mysql://[host]:4000/...), preservando IPv6 reais (contêm ':').
        int schemeIdx = trimmed.indexOf("://");
        if (schemeIdx >= 0) {
            int hostStart = schemeIdx + 3;
            int atIdx = trimmed.indexOf('@', hostStart);
            if (atIdx >= 0) {
                hostStart = atIdx + 1;
            }
            if (hostStart < trimmed.length() && trimmed.charAt(hostStart) == '[') {
                int closeIdx = trimmed.indexOf(']', hostStart + 1);
                if (closeIdx > hostStart) {
                    String host = trimmed.substring(hostStart + 1, closeIdx);
                    if (!host.matches("^[0-9a-fA-F:]+$")) {
                        trimmed = trimmed.substring(0, hostStart) + host + trimmed.substring(closeIdx + 1);
                    }
                }
            }
        }
        return trimmed;
    }

    private static String removerAspas(String valor) {
        if (valor.length() >= 2
                && ((valor.startsWith("\"") && valor.endsWith("\""))
                        || (valor.startsWith("'") && valor.endsWith("'")))) {
            return valor.substring(1, valor.length() - 1).trim();
        }
        return valor;
    }

    private static boolean isLocalHost(String urlLower) {
        return urlLower.contains("://localhost") || urlLower.contains("://127.0.0.1");
    }

    private static Properties carregarProperties() {
        Properties props = new Properties();
        try (InputStream is = ConnectionFactory.class.getResourceAsStream("/db.properties")) {
            if (is != null) {
                props.load(is);
            }
        } catch (IOException ignored) {
            // Mantém fallback para variáveis de ambiente.
        }
        return props;
    }

    private static String primeiroNaoVazio(String... valores) {
        for (String valor : valores) {
            if (valor != null && !valor.isBlank()) {
                return removerAspas(valor.trim());
            }
        }
        return "";
    }

    private static String primeiroNaoNull(String... valores) {
        for (String valor : valores) {
            if (valor != null) {
                return removerAspas(valor);
            }
        }
        return "";
    }
}
