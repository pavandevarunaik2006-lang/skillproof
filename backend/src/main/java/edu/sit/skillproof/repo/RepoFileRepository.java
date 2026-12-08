package edu.sit.skillproof.repo;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface RepoFileRepository extends JpaRepository<RepoFile, Long> {

    List<RepoFile> findByRepoId(long repoId);

    @Modifying
    @Query("delete from RepoFile f where f.repoId = :repoId")
    void deleteByRepoId(long repoId);
}
