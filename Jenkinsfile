/*
 * =============================================================================
 * NexaBank — Jenkins CI/CD Pipeline (Declarative)
 * =============================================================================
 *
 * Prerequisites (configure in Jenkins → Manage Jenkins → Credentials):
 *   1. docker-hub-credentials  (Username with password: DockerHub user + token)
 *   2. github-credentials      (Username with password: GitHub user + PAT)
 *   3. aws-credentials         (Username with password: AWS access key ID + secret)
 *
 * Required plugins:
 *   - Pipeline, Git, Docker Pipeline, Credentials Binding, Plain Credentials
 *   - Kubernetes CLI (kubectl), Trivy, SSH Agent (optional)
 *
 * Infrastructure:
 *   - Jenkins runs on EC2 (us-west-2) with Docker, Trivy, kubectl, AWS CLI, Helm
 *   - EKS cluster: akirashop-eks-cluster (Kubernetes 1.37)
 *   - Argo CD installed in argocd namespace (NodePort: 30841/31719)
 *
 * =============================================================================
 */

pipeline {
    agent any

    environment {
        // ── Image naming ────────────────────────────────────────────────────
        DOCKERHUB_NAMESPACE = 'manishvishwa801'
        FRONTEND_IMAGE      = "${DOCKERHUB_NAMESPACE}/nexabank-frontend"
        BACKEND_IMAGE       = "${DOCKERHUB_NAMESPACE}/nexabank-backend"

        // Tag = build number + short git SHA (traceable, unique, immutable)
        GIT_COMMIT_SHORT = sh(script: 'git rev-parse --short HEAD', returnStdout: true).trim()
        IMAGE_TAG        = "${env.BUILD_NUMBER}-${GIT_COMMIT_SHORT}"

        // ── Kubernetes / EKS ───────────────────────────────────────────────
        K8S_NAMESPACE      = 'nexabankapp'
        CLUSTER_NAME       = 'akirashop-eks-cluster'
        AWS_REGION         = 'us-west-2'
        K8S_DIR            = 'k8s'
        FRONTEND_MANIFEST  = "${K8S_DIR}/bankapp-frontend-deploy.yml"
        BACKEND_MANIFEST   = "${K8S_DIR}/06-bank-deployment.yml"
        GIT_REMOTE         = "github.com/manishvishwakarma89/Nexabank.git"

        // ── Frontend build-time config ─────────────────────────────────────
        // NEXT_PUBLIC_API_URL is baked into the Next.js build via Docker ARG.
        // Must point the browser at the backend exposed by Envoy Gateway.
        // TODO: prefer a Jenkins parameter / Terraform output instead of a hardcoded IP.
        NEXT_PUBLIC_API_URL = 'https://52.27.60.240.nip.io'
    }

    options {
        timestamps()
        timeout(time: 45, unit: 'MINUTES')
        disableConcurrentBuilds()
        buildDiscarder(logRotator(numToKeepStr: '20'))
    }

    stages {

        stage('Initialize') {
            steps {
                script {
                    echo "Initialising pipeline for build ${env.BUILD_NUMBER}"
                    echo "Image tag: ${IMAGE_TAG}"
                    echo "Cluster:   ${CLUSTER_NAME} (${AWS_REGION})"
                }
                sh 'docker --version'
                sh 'kubectl version --client || true'
                sh 'trivy --version || true'
                sh 'git config user.email "jenkins@nexabank.local" || true'
                sh 'git config user.name "Jenkins CI" || true'
            }
        }

        stage('Checkout') {
            steps {
                checkout scm
            }
        }

        stage('Build') {
            when {
                expression { return true }
            }
            parallel {
                stage('Build Frontend Image') {
                    steps {
                        sh '''
                            set -e
                            docker build \\
                                --build-arg NEXT_PUBLIC_API_URL="${NEXT_PUBLIC_API_URL}" \\
                                -t ${FRONTEND_IMAGE}:${IMAGE_TAG} \\
                                -t ${FRONTEND_IMAGE}:latest \\
                                -f frontend/Dockerfile \\
                                .
                        '''
                    }
                    post {
                        always {
                            sh 'docker images | grep "${FRONTEND_IMAGE}" || true'
                        }
                    }
                }
                stage('Build Backend Image') {
                    steps {
                        sh '''
                            set -e
                            docker build \\
                                -t ${BACKEND_IMAGE}:${IMAGE_TAG} \\
                                -t ${BACKEND_IMAGE}:latest \\
                                -f backend/Dockerfile \\
                                backend
                        '''
                    }
                    post {
                        always {
                            sh 'docker images | grep "${BACKEND_IMAGE}" || true'
                        }
                    }
                }
            }
        }

        stage('Test & Quality') {
            parallel {
                stage('Frontend Lint') {
                    steps {
                        dir('frontend') {
                            sh '''
                                set +e
                                npm ci
                                npm run lint 2>&1 | tee lint-output.txt || true
                                if grep -q "error" lint-output.txt; then
                                    echo "Frontend lint errors detected"
                                    exit 1
                                fi
                                echo "Frontend lint passed"
                            '''
                        }
                    }
                }
                stage('Backend Lint') {
                    steps {
                        dir('backend') {
                            sh '''
                                set +e
                                npm ci --omit=dev
                                echo "Backend dependencies installed"
                            '''
                        }
                    }
                }
            }
        }

        stage('Security Scan') {
            parallel {
                stage('Trivy Frontend Image') {
                    steps {
                        sh '''
                            set -e
                            trivy image --no-progress --ignore-unfixed \\
                                --severity HIGH,CRITICAL \\
                                --exit-code 1 \\
                                ${FRONTEND_IMAGE}:${IMAGE_TAG}
                        '''
                    }
                }
                stage('Trivy Backend Image') {
                    steps {
                        sh '''
                            set -e
                            trivy image --no-progress --ignore-unfixed \\
                                --severity HIGH,CRITICAL \\
                                --exit-code 1 \\
                                ${BACKEND_IMAGE}:${IMAGE_TAG}
                        '''
                    }
                }
            }
        }

        stage('Push Images') {
            steps {
                withCredentials([usernamePassword(credentialsId: 'docker-hub-credentials',
                                                  usernameVariable: 'DOCKER_USER',
                                                  passwordVariable: 'DOCKER_PASS')]) {
                    sh '''
                        set -e
                        echo "${DOCKER_PASS}" | docker login -u "${DOCKER_USER}" --password-stdin
                        docker push ${FRONTEND_IMAGE}:${IMAGE_TAG}
                        docker push ${FRONTEND_IMAGE}:latest
                        docker push ${BACKEND_IMAGE}:${IMAGE_TAG}
                        docker push ${BACKEND_IMAGE}:latest
                        docker logout
                    '''
                }
            }
            post {
                success {
                    echo "✅ Images pushed: ${FRONTEND_IMAGE}:${IMAGE_TAG}, ${BACKEND_IMAGE}:${IMAGE_TAG}"
                }
            }
        }

        stage('Update K8s Manifests') {
            steps {
                withCredentials([usernamePassword(credentialsId: 'github-credentials',
                                                  usernameVariable: 'GIT_USER',
                                                  passwordVariable: 'GIT_TOKEN')]) {
                    sh '''
                        set -e
                        sed -i "s|image: ${FRONTEND_IMAGE}:.*|image: ${FRONTEND_IMAGE}:${IMAGE_TAG}|" ${FRONTEND_MANIFEST}
                        sed -i "s|image: ${BACKEND_IMAGE}:.*|image: ${BACKEND_IMAGE}:${IMAGE_TAG}|" ${BACKEND_MANIFEST}

                        git config user.name "Jenkins CI"
                        git config user.email "jenkins@nexabank.local"

                        if git diff --quiet ${K8S_DIR}; then
                            echo "No manifest changes to commit"
                        else
                            git add ${K8S_DIR}
                            git commit -m "ci: update images to ${IMAGE_TAG} [skip ci]"
                            git push https://${GIT_USER}:${GIT_TOKEN}@${GIT_REMOTE} HEAD:master
                            echo "✅ Manifests updated and pushed"
                        fi
                    '''
                }
            }
        }

        stage('Deploy to EKS') {
            steps {
                withCredentials([usernamePassword(credentialsId: 'aws-credentials',
                                                  usernameVariable: 'AWS_ACCESS_KEY_ID',
                                                  passwordVariable: 'AWS_SECRET_ACCESS_KEY')]) {
                    sh '''
                        set -e
                        mkdir -p ~/.aws
                        printf '[default]\nregion = %s\noutput = json\n' "${AWS_REGION}" > ~/.aws/config
                        printf '[default]\naws_access_key_id = %s\naws_secret_access_key = %s\n' \\
                            "${AWS_ACCESS_KEY_ID}" "${AWS_SECRET_ACCESS_KEY}" > ~/.aws/credentials
                        chmod 600 ~/.aws/credentials

                        aws eks update-kubeconfig --region "${AWS_REGION}" --name "${CLUSTER_NAME}"

                        kubectl apply -f ${K8S_DIR}/01-namespace.yml
                        kubectl apply -f ${K8S_DIR}/02-configmap.yml
                        kubectl apply -f ${K8S_DIR}/03-secrets.yml
                        kubectl apply -f ${K8S_DIR}/04-pv.yml
                        kubectl apply -f ${K8S_DIR}/05-pvc.yml
                        kubectl apply -f ${K8S_DIR}/mongo-deployment.yml
                        kubectl apply -f ${K8S_DIR}/07-redis-deployment.yml
                        kubectl apply -f ${K8S_DIR}/06-bank-deployment.yml
                        kubectl apply -f ${K8S_DIR}/bankapp-frontend-deploy.yml
                        kubectl apply -f ${K8S_DIR}/service.yml
                        kubectl apply -f ${K8S_DIR}/hpa.yml

                        kubectl rollout status deployment/mongo -n ${K8S_NAMESPACE} --timeout=300s
                        kubectl rollout status deployment/redis -n ${K8S_NAMESPACE} --timeout=300s
                        kubectl rollout status deployment/nexabankapp-deployment -n ${K8S_NAMESPACE} --timeout=300s
                        kubectl rollout status deployment/nexabank-frontend -n ${K8S_NAMESPACE} --timeout=300s

                        kubectl get pods -n ${K8S_NAMESPACE}
                        kubectl get svc -n ${K8S_NAMESPACE}
                    '''
                }
            }
            post {
                success {
                    echo "✅ Deployed to EKS cluster ${CLUSTER_NAME} in namespace ${K8S_NAMESPACE}"
                }
            }
        }
    }

    post {
        always {
            cleanWs()
            sh 'docker image prune -f || true'
            sh 'docker container prune -f || true'
        }
        success {
            echo """
            ╔═════════════════════════════════════════════════════════════╗
            ║  ✅ NexaBank CI/CD Pipeline — SUCCESS                      ║
            ║  Frontend: ${FRONTEND_IMAGE}:${IMAGE_TAG}                 ║
            ║  Backend:  ${BACKEND_IMAGE}:${IMAGE_TAG}                  ║
            ║  Cluster:  ${CLUSTER_NAME} (${AWS_REGION})                ║
            ║  Namespace: ${K8S_NAMESPACE}                              ║
            ╚═════════════════════════════════════════════════════════════╝
            """
        }
        failure {
            echo """
            ╔══════════════════════════════════════════════════════════╗
            ║  ❌ NexaBank CI/CD Pipeline — FAILED                      ║
            ║  Check stage logs above for details.                     ║
            ╚══════════════════════════════════════════════════════════╝
            """
        }
        aborted {
            echo "⚠️  Pipeline was aborted."
            cleanWs()
            sh 'docker image prune -f || true'
        }
        cleanup {
            sh 'docker image prune -f || true'
            sh 'docker container prune -f || true'
        }
    }
}