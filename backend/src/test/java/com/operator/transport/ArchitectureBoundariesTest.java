package com.operator.transport;

import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.junit.AnalyzeClasses;
import com.tngtech.archunit.junit.ArchTest;
import com.tngtech.archunit.lang.ArchRule;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;

@AnalyzeClasses(packages = "com.operator.transport", importOptions = ImportOption.DoNotIncludeTests.class)
public class ArchitectureBoundariesTest {

    @ArchTest
    static final ArchRule authorizationDoesNotDependOnWorkspaceControllers =
        noClasses()
            .that().resideInAPackage("..authorization..")
            .should().dependOnClassesThat().resideInAPackage("..workspace..");

    @ArchTest
    static final ArchRule financeDoesNotDependOnCommerceControllers =
        noClasses()
            .that().resideInAPackage("..finance..")
            .should().dependOnClassesThat().resideInAPackage("..commerce..");
}
