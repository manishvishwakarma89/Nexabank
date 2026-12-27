# NexaBank — GitOps deployment to EKS with ArgoCD

This directory holds the ArgoCD resources that implement continuous delivery for
NexaBank on EKS.

## How it works

1. **CI** (`.github/workflows/ci.yml`) builds and pushes backend/frontend images,
   then its `update-k8s` job pins the immutable image tag in `k8s/*.yml` and
   commits the change back to git (`main` / `cicd`).
2. **ArgoCD** watches the `k8s` directory of this repo and, whenever the image
   tag changes, automatically syncs the new manifests to the EKS cluster
   (`automated.prune` + `selfHeal` are enabled).
3. **deploy workflow** (`.github/workflows/argocd-deploy.yml`) provisions ArgoCD
   on the EKS cluster (via OIDC + `aws eks update-kubeconfig`) and registers the
   `nexabankapp` Application / `nexabankapp` AppProject.

## Files

- `appproject.yaml` — ArgoCD AppProject scoping the `nexabankapp` project to this
  repo and the `nexabankapp` namespace on the cluster.
- `application.yaml` — ArgoCD Application that syncs the `k8s` path of this repo
  into the `nexabankapp` namespace on the EKS cluster, with automated sync.

## Prerequisites (GitHub repository secrets/vars)

| Name | Type | Purpose |
|------|------|---------|
| `AWS_ROLE_ARN` | Variable | IAM role ARN the workflow assumes to access AWS |
| `AWS_REGION` | Variable (default `us-west-2`) | AWS region of the EKS cluster |
| `EKS_CLUSTER_NAME` | Variable (default `akirashop-eks-cluster`) | EKS cluster name |

The role must allow `eks:DescribeCluster` and `sts:AssumeRole` for the GitHub
OIDC provider, and `k8s` access via the cluster's `aws-auth` ConfigMap (the
GitHub Actions role/user must be mapped in `aws-auth`).

## Manual sync

To force a sync outside of the automated loop:

```sh
argocd app sync nexabankapp
# or, via kubectl once ArgoCD is installed:
kubectl -n argocd annotate application nexabankapp \
  argocd.argoproj.io/sync-options="Prune=true"
```
