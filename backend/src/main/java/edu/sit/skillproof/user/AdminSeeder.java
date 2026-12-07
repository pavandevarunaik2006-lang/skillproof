package edu.sit.skillproof.user;

import edu.sit.skillproof.config.AppProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

/** Creates the first admin from ADMIN_EMAIL and ADMIN_PASSWORD if that account does not exist (D4). */
@Component
public class AdminSeeder implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(AdminSeeder.class);

    private final AppProperties properties;
    private final UserRepository users;
    private final AccountService accounts;

    public AdminSeeder(AppProperties properties, UserRepository users, AccountService accounts) {
        this.properties = properties;
        this.users = users;
        this.accounts = accounts;
    }

    @Override
    public void run(ApplicationArguments args) {
        AppProperties.Admin admin = properties.admin();
        if (admin == null || isBlank(admin.email()) || isBlank(admin.password())) {
            log.info("ADMIN_EMAIL or ADMIN_PASSWORD not set; no admin account seeded");
            return;
        }
        if (users.existsByEmailIgnoreCase(admin.email().trim())) {
            return;
        }
        accounts.createSeedAdmin(admin.email(), admin.password(), admin.name());
        log.info("Seeded admin account from environment variables");
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }
}
